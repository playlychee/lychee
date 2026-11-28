"use client";

import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { formatUnits, toHex, type Address, type Hash } from "viem";
import { useBalance, useConnection, usePublicClient, useWriteContract } from "wagmi";
import { GENESIS, MACHINE_ADDRESS, MACHINE_DEPLOY_BLOCK, RARITIES, type Rarity } from "@/config/machine";
import { activeChain } from "@/lib/blockchain/chains";
import { lycheeMachineAbi } from "@/lib/blockchain/machine-abi";
import { friendlyWalletError } from "@/components/wallet/connect-button";
import { rewardByToken, useOnchainMachine, type OnchainMachine } from "./use-onchain-machine";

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
  settleTx: Hash;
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
    refetchInterval: 10_000,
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
      const rows = await Promise.all(
        ids.map((id) => client!.readContract({ address: MACHINE_ADDRESS!, abi: lycheeMachineAbi, functionName: "pulls", args: [id] })),
      );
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
        if (status === STATUS.Settled) {
          const logs = await client.getContractEvents({ address: machine.address, abi: lycheeMachineAbi, eventName: "PullSettled", args: { pullId: pull.pullId }, fromBlock });
          const ev = logs[0];
          if (!ev) throw new Error("Settled, but the settlement event could not be found. Check Activity.");
          const reward = rewardByToken(machine, ev.args.token!);
          const res: PaidResult = {
            id: `pull-${pull.pullId}`,
            pullId: pull.pullId,
            rarity: RARITIES[Number(ev.args.rarity)] ?? "common",
            token: ev.args.token!,
            symbol: reward?.symbol ?? "?",
            name: reward?.name ?? "Unknown token",
            amount: ev.args.amount!,
            decimals: reward?.decimals ?? 18,
            requestTx: reqTx,
            settleTx: ev.transactionHash!,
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
      setRequestTx(hash);
      setPhase("submitted");
      const receipt = await client.waitForTransactionReceipt({ hash, timeout: 120_000 });
      if (receipt.status !== "success") throw new Error("The pull transaction reverted. Nothing was charged except network gas.");
      const logs = await client.getContractEvents({ address: machine.address, abi: lycheeMachineAbi, eventName: "PullRequested", blockHash: receipt.blockHash });
      const mine = logs.find((l) => l.transactionHash === hash);
      if (!mine) throw new Error("Pull confirmed, but its event was not found. Check Activity.");
      setSession((s) => ({ pulls: s.pulls + 1, spent: s.spent + machine.price }));
      const block = await client.getBlock({ blockHash: receipt.blockHash });
      const requestedAt = Number(block.timestamp) * 1000;
      await awaitSettlement(
        { pullId: mine.args.pullId!, requestedAt, refundableAt: requestedAt + machine.settlementTimeout * 1000, paid: machine.price },
        receipt.blockNumber,
        hash,
        run,
      );
    } catch (e) {
      if (run !== runRef.current) return;
      setError(friendlyWalletError(e));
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
        await client.waitForTransactionReceipt({ hash });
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
        const r = await client.waitForTransactionReceipt({ hash });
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
