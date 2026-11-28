"use client";

import { useSearchParams } from "next/navigation";
import { ArrowUpRight, Check, Search, X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPublicClient, decodeEventLog, formatUnits, http, isHash, parseAbiItem, type Hex, type PublicClient } from "viem";
import { MACHINE_ADDRESS, MACHINE_DEPLOY_BLOCK, RANDOMNESS_ADDRESS, RARITY_META } from "@/config/machine";
import { ACTIVE_NETWORK, explorerTx } from "@/config/network";
import { registryToken } from "@/config/tokens";
import { activeChain } from "@/lib/blockchain/chains";
import { lycheeMachineAbi } from "@/lib/blockchain/machine-abi";
import { chainLink, randomnessFor, RARITY_NAME, rarityFor, rarityRoll, selectReward, type RewardState } from "@/lib/fairness/onchain";
import { cn, formatInt, shortAddress } from "@/lib/utils";

type Step = { label: string; value: string; ok: boolean | null; note?: string };
type Verdict = "verified" | "mismatch" | "pending" | "refunded";
type Result =
  | { kind: "pull"; pullId: bigint; verdict: Verdict; headline: string; steps: Step[]; links: { label: string; href: string }[] }
  | { kind: "error"; message: string };

const pullRequested = parseAbiItem("event PullRequested(uint256 indexed pullId, address indexed player, uint256 price, uint32 configVersion, bytes32 userSeed)");
const pullSettled = parseAbiItem(
  "event PullSettled(uint256 indexed pullId, address indexed player, uint256 indexed rewardId, address token, uint256 amount, uint8 rarity, bytes32 randomness)",
);
const seedRevealed = parseAbiItem("event SeedRevealed(uint256 indexed index, uint256 indexed pullId, bytes32 seed, bytes32 randomness, bool delivered)");
const chainCommitted = parseAbiItem("event ChainCommitted(bytes32 head)");

const STATUS = ["none", "pending", "settled", "refunded"] as const;
const label = (code: number) => RARITY_META[RARITY_NAME[code] ?? "common"].label;

function rpc() {
  return createPublicClient({ chain: activeChain, transport: http(undefined, { timeout: 15_000, retryCount: 3 }) }) as PublicClient;
}

/** Accepts "12", "#12", "pull-12" or a transaction hash that requested, revealed or settled a pull. */
async function resolvePullId(c: PublicClient, input: string): Promise<bigint | string> {
  const n = input.match(/^(?:#|pull-)?(\d{1,12})$/i);
  if (n) return BigInt(n[1]);
  if (!isHash(input)) return "Enter a pull number (for example 12) or a 32-byte transaction hash (0x…).";
  let receipt;
  try {
    receipt = await c.getTransactionReceipt({ hash: input as Hex });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    return /could not be found|not found/i.test(msg) ? `No transaction with that hash on ${ACTIVE_NETWORK.name}.` : `The RPC could not be reached: ${msg.split("\n")[0]}`;
  }
  for (const l of receipt.logs) {
    const addr = l.address.toLowerCase();
    if (addr === MACHINE_ADDRESS?.toLowerCase()) {
      try {
        const d = decodeEventLog({ abi: lycheeMachineAbi, data: l.data, topics: l.topics });
        if ("pullId" in (d.args as object)) return (d.args as { pullId: bigint }).pullId;
      } catch {}
    }
    if (addr === RANDOMNESS_ADDRESS?.toLowerCase()) {
      try {
        const d = decodeEventLog({ abi: [seedRevealed], data: l.data, topics: l.topics });
        return d.args.pullId;
      } catch {}
    }
  }
  return "That transaction didn't request, reveal or settle a Lychee pull.";
}

async function verifyPull(c: PublicClient, pullId: bigint): Promise<Result> {
  if (!MACHINE_ADDRESS || !RANDOMNESS_ADDRESS) return { kind: "error", message: "No Lychee machine is configured for this network." };
  const range = { fromBlock: MACHINE_DEPLOY_BLOCK, toBlock: "latest" as const };
  const p = await c.readContract({ address: MACHINE_ADDRESS, abi: lycheeMachineAbi, functionName: "pulls", args: [pullId] });
  const [player, statusCode, settledRarity, , , legendaryBps, rareBps, paid, rewardId] = p as unknown as [string, number, number, number, bigint, number, number, bigint, bigint];
  const status = STATUS[Number(statusCode)] ?? "none";
  if (status === "none") return { kind: "error", message: `Pull #${pullId} doesn't exist on the Lychee machine.` };

  const [req] = await c.getLogs({ address: MACHINE_ADDRESS, event: pullRequested, args: { pullId }, ...range });
  const steps: Step[] = [];
  const links: { label: string; href: string }[] = [];
  const addLink = (l: string, h?: string | null) => h && links.push({ label: l, href: h });
  addLink("Pull transaction", req && explorerTx(req.transactionHash));
  steps.push({
    label: "PullRequested · player, price, userSeed",
    value: req ? `${shortAddress(player)} paid ${formatUnits(paid, 18)} HYPE · userSeed ${req.args.userSeed}` : "event not found in range",
    ok: req ? true : null,
    note: `Odds snapshotted for this pull: legendary ${legendaryBps} bps, rare ${rareBps} bps, common ${10_000 - legendaryBps - rareBps} bps.`,
  });

  if (status === "pending") {
    return { kind: "pull", pullId, verdict: "pending", headline: "Awaiting the operator's seed reveal. Check back in a few seconds.", steps, links };
  }
  if (status === "refunded") {
    return { kind: "pull", pullId, verdict: "refunded", headline: "Not settled in time — the player was refunded in full.", steps, links };
  }

  const [[rev], [set]] = await Promise.all([
    c.getLogs({ address: RANDOMNESS_ADDRESS, event: seedRevealed, args: { pullId }, ...range }),
    c.getLogs({ address: MACHINE_ADDRESS, event: pullSettled, args: { pullId }, ...range }),
  ]);
  if (!rev || !set || !req) return { kind: "error", message: "The RPC didn't return this pull's events. Try again in a moment." };
  addLink("Reveal + settlement", explorerTx(set.transactionHash));
  const seed = rev.args.seed!;
  const index = rev.args.index!;

  // 1. The seed belongs to the committed hash chain.
  let prev: Hex | undefined;
  if (index > 0n) {
    const [p0] = await c.getLogs({ address: RANDOMNESS_ADDRESS, event: seedRevealed, args: { index: index - 1n }, ...range });
    prev = p0?.args.seed;
  } else {
    const commits = await c.getLogs({ address: RANDOMNESS_ADDRESS, event: chainCommitted, fromBlock: 0n, toBlock: rev.blockNumber! });
    prev = commits.at(-1)?.args.head;
  }
  const link = chainLink(seed);
  steps.push({
    label: `keccak256(seed #${index}) = ${index > 0n ? `seed #${index - 1n}` : "committed head"}`,
    value: link,
    ok: prev ? link.toLowerCase() === prev.toLowerCase() : null,
    note: prev
      ? "The seed was fixed before the pull: it's the preimage of the previously revealed value, committed when the chain was set up."
      : "Couldn't load the previous link from the RPC.",
  });

  // 2. Randomness = keccak256(abi.encode(seed, userSeed, pullId)).
  const rand = randomnessFor(seed, req.args.userSeed!, pullId);
  steps.push({
    label: "keccak256(abi.encode(seed, userSeed, pullId))",
    value: rand,
    ok: rand === rev.args.randomness && rand === set.args.randomness,
    note: "Must equal the randomness recorded in both SeedRevealed and PullSettled.",
  });

  // 3. Rarity roll against the snapshotted odds.
  const roll = rarityRoll(rand, pullId);
  const expectRarity = rarityFor(roll, legendaryBps, rareBps);
  steps.push({
    label: 'keccak256(abi.encode(rand, pullId, "rarity")) mod 10000',
    value: `${roll} → ${label(expectRarity)}`,
    ok: expectRarity === Number(set.args.rarity) && expectRarity === Number(settledRarity),
    note: `legendary < ${legendaryBps}, rare < ${legendaryBps + rareBps}, otherwise common. Recorded: ${label(Number(set.args.rarity))}.`,
  });

  // 4. Token pick, replayed over the inventory just before settlement (needs historical state).
  let pickStep: Step;
  try {
    const before = await c.readContract({ address: MACHINE_ADDRESS, abi: lycheeMachineAbi, functionName: "getRewards", blockNumber: set.blockNumber! - 1n });
    const rewards: RewardState[] = (before as readonly { rarity: number; active: boolean; capsules: number }[]).map((r) => ({ rarity: Number(r.rarity), active: r.active, capsules: Number(r.capsules) }));
    // Earlier settlements in the same block consumed capsules before this one.
    const sameBlock = await c.getLogs({ address: MACHINE_ADDRESS, event: pullSettled, fromBlock: set.blockNumber!, toBlock: set.blockNumber! });
    for (const l of sameBlock) if (l.logIndex! < set.logIndex! && rewards[Number(l.args.rewardId)]) rewards[Number(l.args.rewardId)].capsules--;
    const picked = selectReward(rewards, expectRarity, rand, pullId);
    const avail = rewards.filter((r) => r.rarity === expectRarity && r.active && r.capsules > 0).length;
    pickStep = {
      label: `keccak256(abi.encode(rand, pullId, "token")) mod ${avail}`,
      value: picked === null ? "tier empty" : `reward #${picked}`,
      ok: picked === Number(rewardId),
      note: `Uniform over the ${avail} ${label(expectRarity).toLowerCase()} rewards that had capsules. Recorded: reward #${rewardId}.`,
    };
  } catch {
    pickStep = {
      label: 'keccak256(abi.encode(rand, pullId, "token")) mod available',
      value: `reward #${rewardId}`,
      ok: null,
      note: "This RPC doesn't serve historical state, so the token pick can't be replayed here.",
    };
  }
  steps.push(pickStep);

  const t = registryToken(set.args.token!);
  const amount = t ? formatInt(Number(formatUnits(set.args.amount!, t.decimals))) : set.args.amount!.toString();
  const bad = steps.some((s) => s.ok === false);
  return {
    kind: "pull",
    pullId,
    verdict: bad ? "mismatch" : "verified",
    headline: bad
      ? "Mismatch: the recorded result does not follow from these inputs."
      : `Verified: ${amount} ${t?.symbol ?? shortAddress(set.args.token!)}, ${label(Number(set.args.rarity))}.`,
    steps,
    links,
  };
}

export function Verifier() {
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("pull") ?? params.get("tx") ?? "");
  const [res, setRes] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (value: string) => {
    const v = value.trim();
    if (!v) return;
    setBusy(true);
    try {
      const c = rpc();
      const id = await resolvePullId(c, v);
      setRes(typeof id === "string" ? { kind: "error", message: id } : await verifyPull(c, id));
    } catch (e) {
      setRes({ kind: "error", message: `The RPC could not be reached: ${e instanceof Error ? e.message.split("\n")[0] : "unknown error"}` });
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const initial = params.get("pull") ?? params.get("tx");
    if (initial) queueMicrotask(() => run(initial));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          run(q);
        }}
      >
        <label className="relative flex-1">
          <span className="sr-only">Pull number or transaction hash</span>
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-2" aria-hidden />
          <input className="input num h-11 pl-9" placeholder="Pull number (e.g. 12)  or  0x… transaction hash" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <button className="btn btn-primary h-11" disabled={busy}>
          {busy ? "Verifying…" : "Verify"}
        </button>
      </form>

      <div aria-live="polite">
        {res?.kind === "error" && (
          <p className="border border-crimson/40 bg-crimson/5 px-4 py-3 text-[13.5px]" style={{ borderRadius: 2 }}>
            {res.message}
          </p>
        )}
        {res?.kind === "pull" && <PullSteps res={res} />}
      </div>
    </div>
  );
}

function Mark({ ok }: { ok: boolean | null }) {
  if (ok === null) return <span className="inline-block h-4 w-4 rounded-full border border-line-2" aria-label="not compared" />;
  return ok ? <Check size={16} className="text-up" aria-label="matches" /> : <X size={16} className="text-crimson" aria-label="mismatch" />;
}

function PullSteps({ res }: { res: Extract<Result, { kind: "pull" }> }) {
  const tone = res.verdict === "verified" ? "text-up" : res.verdict === "mismatch" ? "text-crimson" : "text-fg-1";
  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
        <div className="flex items-center gap-2">
          <span className="tag">Onchain</span>
          <span className="num text-[13px] text-fg-1">Pull #{res.pullId.toString()}</span>
        </div>
        <span className={cn("text-[13.5px]", tone)}>{res.headline}</span>
      </div>
      <ol>
        {res.steps.map((s, i) => (
          <li key={i} className="grid grid-cols-[24px_1fr] gap-3 border-b border-line/60 px-5 py-3.5 last:border-0">
            <Mark ok={s.ok} />
            <div className="min-w-0">
              <div className="num text-[12px] text-fg-2">{s.label}</div>
              <div className="num mt-1 break-all text-[13px]">{s.value}</div>
              {s.note && <div className="t-caption mt-1">{s.note}</div>}
            </div>
          </li>
        ))}
      </ol>
      {res.links.length > 0 && (
        <div className="flex flex-wrap gap-x-5 gap-y-1 border-t border-line px-5 py-3">
          {res.links.map((l) => (
            <a key={l.href} href={l.href} target="_blank" rel="noreferrer" className="link inline-flex items-center gap-1 text-[13px]">
              {l.label} <ArrowUpRight size={12} aria-hidden />
            </a>
          ))}
        </div>
      )}
      <p className="t-caption border-t border-line px-5 py-3">
        Recomputed in your browser from events read directly from {ACTIVE_NETWORK.name}. The seed chain is operator-generated: this proves the
        seed was fixed before your pull, not that the operator can&rsquo;t see seeds in advance.
      </p>
    </div>
  );
}
