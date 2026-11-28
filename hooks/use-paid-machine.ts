"use client";

import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { formatUnits, parseEventLogs, toHex, type Address, type Hash, type PublicClient, type TransactionReceipt } from "viem";
import { useBalance, useConnection, usePublicClient, useWriteContract } from "wagmi";
import { GENESIS, MACHINE_ADDRESS, MACHINE_DEPLOY_BLOCK, RARITIES, type Rarity } from "@/config/machine";
import { activeChain } from "@/lib/blockchain/chains";
import { lycheeMachineAbi } from "@/lib/blockchain/machine-abi";
import { friendlyWalletError } from "@/components/wallet/connect-button";
import { useOnchainMachine, type OnchainMachine } from "./use-onchain-machine";

export type PaidPhase =
  | "idle"
  | "review" // user sees price, fee, odds; must confirm
  | "signing" // wallet prompt open
  | "submitted" // tx broadcast, waiting for inclusion
  | "settling" // pull recorded onchain, waiting for the randomness provider
  | "mixing"
  | "dispensing"
  | "opening"
  | "revealed"
  | "refundable" // settlement timed out; player can reclaim the full price
  | "error";

export interface PaidResult {
  id: string; // "pull-<id>"
  pullId: bigint;
  rarity: Rarity;
  token: Address;
  symbol: string;
  name: string;
  amount: bigint;
  decimals: number;
  requestTx: Hash;
  /** Settlement tx, when its event could be read (the public RPC is sometimes rate-limited). */
  settleTx?: Hash;
}

export interface PendingPull {
  pullId: bigint;
  requestedAt: number; // ms
  refundableAt: number; // ms
  paid: bigint;
}

const STATUS = { None: 0, Pending: 1, Settled: 2, Refunded: 3 } as const;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const LOOKBACK = 500_000n;

/** Retry a read with backoff — the public Elysium RPC rate-limits bursts. */
async function retry<T>(fn: () => Promise<T>, tries = 5, baseMs = 600): Promise<T> {
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    try {
      return await fn();
    } catch (e) {
      last = e;
      if (i < tries - 1) await sleep(baseMs * 2 ** i);
    }
  }
  throw last;
}

/**
 * Poll for a receipt, tolerating RPC errors. Once a pull is sent it is onchain whatever the
 * RPC says, so a failed read must never look like a failed pull.
 */
async function waitForReceipt(client: PublicClient, hash: Hash, run: () => boolean, timeoutMs = 600_000): Promise<TransactionReceipt | null> {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end && run()) {
    const r = await client.getTransactionReceipt({ hash }).catch(() => null);
    if (r) return r;
    await sleep(2000);
  }
  return null;
}

export const SENT_NOT_CONFIRMED =
  "Your pull was sent but the network hasn't confirmed it to this page yet. Don't pull again — it will appear under Pending or in Activity once confirmed.";

// ---------------------------------------------------------------------------
// Eligibility attestation (per wallet, per browser). A legal gate is still required
// server-side before launch; this is the minimum in-product acknowledgement.
// ---------------------------------------------------------------------------
const ATTEST_KEY = "lychee.attest.v1";
const attestListeners = new Set<() => void>();
function readAttest(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(ATTEST_KEY) ?? "{}");
  } catch {
    return {};
  }
}
let attestCache: Record<string, number> | null = null;
export const attestStore = {
  subscribe(l: () => void) {
    attestListeners.add(l);
    return () => attestListeners.delete(l);
  },
  get() {
    return (attestCache ??= readAttest());
  },
  set(address: string, value: boolean) {
    const next = { ...attestStore.get() };
    if (value) next[address.toLowerCase()] = Date.now();
    else delete next[address.toLowerCase()];
    attestCache = next;
    try {
      localStorage.setItem(ATTEST_KEY, JSON.stringify(next));
    } catch {
      /* in-memory only */
    }
    attestListeners.forEach((l) => l());
  },
};
const EMPTY = {};

function randomSeed(): `0x${string}` {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return toHex(b);
}

/** Pending (unsettled) pulls of a player, discovered from PullRequested events — survives reloads. */
export function usePendingPulls(player?: Address, machine?: OnchainMachine | null) {
  const client = usePublicClient({ chainId: activeChain.id });
  return useQuery<PendingPull[]>({
    queryKey: ["pending-pulls", player, MACHINE_ADDRESS],
    enabled: !!player && !!MACHINE_ADDRESS && !!client && !!machine,
    refetchInterval: 15_000,
    queryFn: async () => {
      const to = await client!.getBlockNumber();
      const floor = MACHINE_DEPLOY_BLOCK;
      const from = to > LOOKBACK && to - LOOKBACK > floor ? to - LOOKBACK : floor;
      const logs = await client!.getContractEvents({
        address: MACHINE_ADDRESS!,
        abi: lycheeMachineAbi,
        eventName: "PullRequested",
        args: { player: player! },
        fromBlock: from,
        toBlock: to,
      });
      const ids = [...new Set(logs.map((l) => l.args.pullId!))].slice(-50);
      // One multicall instead of one RPC call per pull (the public RPC rate-limits bursts).
      const rows = await client!.multicall({
        allowFailure: false,
        contracts: ids.map((id) => ({ address: MACHINE_ADDRESS!, abi: lycheeMachineAbi, functionName: "pulls", args: [id] }) as const),
      });
      return rows
        .map((r, i) => ({ id: ids[i], r }))
        .filter(({ r }) => Number(r[1]) === STATUS.Pending)
        .map(({ id, r }) => ({
          pullId: id,
          requestedAt: Number(r[4]) * 1000,
          refundableAt: (Number(r[4]) + machine!.settlementTimeout) * 1000,
          paid: r[7],
        }));
    },
  });
}

export function usePaidMachine() {
  const onchain = useOnchainMachine();
  const machine = onchain.machine;
  const { address, isConnected, chainId } = useConnection();
  const client = usePublicClient({ chainId: activeChain.id });
  const { writeContractAsync } = useWriteContract();
  const balance = useBalance({ address, chainId: activeChain.id, query: { enabled: !!address, refetchInterval: 15_000 } });
  const attestations = useSyncExternalStore(attestStore.subscribe, attestStore.get, () => EMPTY as Record<string, number>);

  const [phase, setPhase] = useState<PaidPhase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PaidResult | null>(null);
  const [requestTx, setRequestTx] = useState<Hash | null>(null);
  const [activePull, setActivePull] = useState<PendingPull | null>(null);
  const [feeEstimate, setFeeEstimate] = useState<bigint | null>(null);
  const [session, setSession] = useState({ pulls: 0, spent: 0n });
  const [claim, setClaim] = useState<{ token: Address; state: "idle" | "signing" | "pending" | "done" | "error"; tx?: Hash; error?: string } | null>(null);
  const skipRef = useRef(false);
  const runRef = useRef(0);

  const wrongNetwork = isConnected && chainId !== activeChain.id;

  /**
   * Estimate gas and add a 30% margin. Some reward tokens run extra logic on transfer, so a
   * wallet's tight estimate can occasionally run out of gas. Unused gas is never charged.
   */
  const gasWithMargin = useCallback(
    async (functionName: "pull" | "claim" | "refund", args: readonly unknown[], value?: bigint) => {
      if (!client || !address || !MACHINE_ADDRESS) return undefined;
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const g = await client.estimateContractGas({ account: address, address: MACHINE_ADDRESS, abi: lycheeMachineAbi, functionName, args: args as any, value } as any);
        return (g * 13n) / 10n;
      } catch {
        return undefined; // let the wallet estimate; it will surface the revert reason
      }
    },
    [client, address],
  );
  const attested = !!address && !!attestations[address.toLowerCase()];
  const price = machine?.price ?? null;

  const blocker: string | null = !onchain.configured
    ? "No Lychee machine is deployed on this network."
    : !machine
      ? onchain.isError
        ? "The machine contract could not be read. Check the RPC."
        : "Reading the machine…"
      : machine.paused
        ? "The machine is paused."
        : !machine.paidPullsEnabled
          ? "The machine opens soon — pulls aren't switched on yet."
          : !machine.isOpen
            ? "The machine is closed: a rarity tier has no capsules left for new pulls."
            : !isConnected
              ? "Connect a wallet to pull."
              : wrongNetwork
                ? `Switch your wallet to ${activeChain.name}.`
                : null;

  const insufficient = !!price && !!balance.data && balance.data.value < price + (feeEstimate ?? 0n);
  const busy = !["idle", "review", "revealed", "refundable", "error"].includes(phase);

  /** Step 1 — open the review panel and estimate the network fee. Never sends anything. */
  const review = useCallback(async () => {
    if (blocker || !machine || !address || !client) return;
    setError(null);
    setPhase("review");
    try {
      const [gas, gasPrice] = await Promise.all([
        client.estimateContractGas({ account: address, address: machine.address, abi: lycheeMachineAbi, functionName: "pull", args: [randomSeed()], value: machine.price }),
        client.getGasPrice(),
      ]);
      setFeeEstimate((gas * 12n) / 10n * gasPrice);
    } catch {
      setFeeEstimate(null);
    }
  }, [blocker, machine, address, client]);

  const cancel = useCallback(() => {
    runRef.current++;
    setPhase("idle");
    setError(null);
  }, []);

  const animate = useCallback(async (run: number) => {
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const steps: [PaidPhase, number][] = reduce ? [["opening", 300]] : [["mixing", 1050], ["dispensing", 650], ["opening", GENESIS.revealMs - 1700]];
    for (const [p, ms] of steps) {
      if (skipRef.current || run !== runRef.current) break;
      setPhase(p);
      await sleep(ms);
    }
    if (run === runRef.current) setPhase("revealed");
  }, []);

  /** Wait for the randomness provider to settle `pullId`, then show the real result. */
  const awaitSettlement = useCallback(
    async (pull: PendingPull, fromBlock: bigint, reqTx: Hash, run: number) => {
      if (!client || !machine) return;
      setActivePull(pull);
      setPhase("settling");
      while (run === runRef.current) {
        const p = await client.readContract({ address: machine.address, abi: lycheeMachineAbi, functionName: "pulls", args: [pull.pullId] }).catch(() => null);
        const status = p ? Number(p[1]) : STATUS.Pending;
        if (status === STATUS.Settled && p) {
          // Prefer the PullSettled event (exact amount + settlement tx); fall back to the pull's
          // recorded reward if the RPC won't serve logs right now. Both come from chain state.
          const ev = await retry(() => client.getContractEvents({ address: machine.address, abi: lycheeMachineAbi, eventName: "PullSettled", args: { pullId: pull.pullId }, fromBlock }), 4)
            .then((l) => l[0])
            .catch(() => undefined);
          const reward = ev ? machine.rewards.find((r) => r.token.toLowerCase() === ev.args.token!.toLowerCase()) : machine.rewards.find((r) => BigInt(r.id) === p[8]);
          if (!reward && !ev) {
            setActivePull(null);
            setError("Your pull settled onchain. See Activity or Portfolio for the reward.");
            setPhase("error");
            return;
          }
          const res: PaidResult = {
            id: `pull-${pull.pullId}`,
            pullId: pull.pullId,
            rarity: RARITIES[Number(ev ? ev.args.rarity : p[2])] ?? "common",
            token: (ev?.args.token ?? reward!.token) as Address,
            symbol: reward?.symbol ?? "?",
            name: reward?.name ?? "Unknown token",
            amount: ev?.args.amount ?? reward!.amountPerPull,
            decimals: reward?.decimals ?? 18,
            requestTx: reqTx,
            settleTx: ev?.transactionHash ?? undefined,
          };
          // Outcome is final onchain before any animation plays.
          setResult(res);
          setActivePull(null);
          skipRef.current = false;
          await animate(run);
          return;
        }
        if (status === STATUS.Refunded) {
          setActivePull(null);
          setError("This pull was refunded.");
          setPhase("error");
          return;
        }
        // Use chain time (not only the wall clock): the contract decides refundability by block.timestamp.
        const chainNow = await client.getBlock().then((b) => Number(b.timestamp) * 1000).catch(() => 0);
        if (Math.max(Date.now(), chainNow) >= pull.refundableAt) {
          setPhase("refundable");
          return;
        }
        await sleep(1500);
      }
    },
    [client, machine, animate],
  );

  /** Step 2 — the user confirmed in the review panel: ask the wallet to send exactly `price`. */
  const confirm = useCallback(async () => {
    if (blocker || !machine || !client || !address || !attested) return;
    const run = ++runRef.current;
    setError(null);
    setResult(null);
    setClaim(null);
    setPhase("signing");
    let sent = false;
    try {
      const seed = randomSeed();
      const hash = await writeContractAsync({
        address: machine.address,
        abi: lycheeMachineAbi,
        functionName: "pull",
        args: [seed],
        value: machine.price,
        chainId: activeChain.id,
        gas: await gasWithMargin("pull", [seed], machine.price),
      });
      sent = true;
      setRequestTx(hash);
      setPhase("submitted");
      // From here the pull is onchain: RPC hiccups mean "keep waiting", never "failed".
      const receipt = await waitForReceipt(client, hash, () => run === runRef.current);
      if (run !== runRef.current) return;
      if (!receipt) {
        setError(SENT_NOT_CONFIRMED);
        setPhase("error");
        return;
      }
      if (receipt.status !== "success") throw new Error("The pull transaction reverted. Nothing was charged except network gas.");
      // The pull id is in the receipt's own logs — no extra RPC call needed.
      const mine = parseEventLogs({ abi: lycheeMachineAbi, eventName: "PullRequested", logs: receipt.logs }).find(
        (l) => l.address.toLowerCase() === machine.address.toLowerCase(),
      );
      if (!mine) throw new Error("Pull confirmed, but its event was not found. Check Activity.");
      setSession((s) => ({ pulls: s.pulls + 1, spent: s.spent + machine.price }));
      const requestedAt = await retry(() => client.getBlock({ blockHash: receipt.blockHash }), 3)
        .then((b) => Number(b.timestamp) * 1000)
        .catch(() => Date.now());
      await awaitSettlement(
        { pullId: mine.args.pullId!, requestedAt, refundableAt: requestedAt + machine.settlementTimeout * 1000, paid: machine.price },
        receipt.blockNumber,
        hash,
        run,
      );
    } catch (e) {
      if (run !== runRef.current) return;
      // A read failing after the wallet sent the pull is not a failed pull.
      const rpcHiccup = sent && /RPC Request failed|HTTP request failed|rate limit|429|timed? ?out/i.test(String((e as { shortMessage?: string; message?: string })?.shortMessage ?? (e as Error)?.message));
      setError(rpcHiccup ? SENT_NOT_CONFIRMED : friendlyWalletError(e));
      setPhase("error");
    } finally {
      onchain.refetch();
      balance.refetch();
    }
  }, [blocker, machine, client, address, attested, writeContractAsync, awaitSettlement, onchain, balance, gasWithMargin]);

  /** Resume watching a pending pull (e.g. after a reload). */
  const resume = useCallback(
    async (pull: PendingPull) => {
      if (!client || !machine) return;
      const run = ++runRef.current;
      setResult(null);
      try {
        const to = await client.getBlockNumber();
        await awaitSettlement(pull, to > LOOKBACK ? to - LOOKBACK : 0n, "0x" as Hash, run);
      } catch (e) {
        setError(friendlyWalletError(e));
        setPhase("error");
      }
    },
    [client, machine, awaitSettlement],
  );

  const refund = useCallback(
    async (pullId: bigint) => {
      if (!machine || !client) return;
      setError(null);
      try {
        const hash = await writeContractAsync({ address: machine.address, abi: lycheeMachineAbi, functionName: "refund", args: [pullId], chainId: activeChain.id, gas: await gasWithMargin("refund", [pullId]) });
        if (!(await waitForReceipt(client, hash, () => true))) throw new Error("Refund sent but not confirmed yet. Check your wallet before trying again.");
        setActivePull(null);
        setPhase("idle");
      } catch (e) {
        setError(friendlyWalletError(e));
      } finally {
        onchain.refetch();
        balance.refetch();
      }
    },
    [machine, client, writeContractAsync, onchain, balance, gasWithMargin],
  );

  const claimReward = useCallback(
    async (token: Address) => {
      if (!machine || !client) return;
      setClaim({ token, state: "signing" });
      try {
        const hash = await writeContractAsync({ address: machine.address, abi: lycheeMachineAbi, functionName: "claim", args: [token], chainId: activeChain.id, gas: await gasWithMargin("claim", [token]) });
        setClaim({ token, state: "pending", tx: hash });
        const r = await waitForReceipt(client, hash, () => true);
        if (!r) {
          setClaim({ token, state: "error", tx: hash, error: "Claim sent but not confirmed yet. Check your wallet before claiming again." });
          return;
        }
        setClaim({ token, state: r.status === "success" ? "done" : "error", tx: hash, error: r.status === "success" ? undefined : "Claim reverted." });
      } catch (e) {
        setClaim({ token, state: "error", error: friendlyWalletError(e) });
      }
    },
    [machine, client, writeContractAsync, gasWithMargin],
  );

  const skip = useCallback(() => {
    skipRef.current = true;
    setPhase((p) => (p === "mixing" || p === "dispensing" || p === "opening" ? "revealed" : p));
  }, []);

  const reset = useCallback(() => {
    runRef.current++;
    setPhase("idle");
    setResult(null);
    setError(null);
    setClaim(null);
  }, []);

  // A wallet/account change abandons any in-flight UI flow (the chain state is unaffected).
  const walletKey = `${address ?? ""}:${chainId ?? ""}`;
  const [lastWalletKey, setLastWalletKey] = useState(walletKey);
  if (walletKey !== lastWalletKey) {
    setLastWalletKey(walletKey);
    setPhase("idle");
    setActivePull(null);
  }
  useEffect(() => {
    runRef.current++;
  }, [walletKey]);

  return {
    onchain,
    machine,
    address,
    phase,
    error,
    result,
    requestTx,
    activePull,
    feeEstimate,
    session,
    claim,
    blocker,
    insufficient,
    attested,
    busy,
    balance: balance.data ? { value: balance.data.value, formatted: formatUnits(balance.data.value, 18) } : null,
    setAttested: (v: boolean) => address && attestStore.set(address, v),
    review,
    cancel,
    confirm,
    resume,
    refund,
    claimReward,
    skip,
    reset,
  };
}
