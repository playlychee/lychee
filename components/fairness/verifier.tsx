"use client";

import { useSearchParams } from "next/navigation";
import { Check, Search, X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPublicClient, decodeEventLog, http, isHash, type TransactionReceipt } from "viem";
import { RARITY_META } from "@/config/machine";
import { ACTIVE_NETWORK, explorerTx } from "@/config/network";
import { MACHINE_ADDRESS } from "@/config/machine";
import { registryToken } from "@/config/tokens";
import { activeChain } from "@/lib/blockchain/chains";
import { lycheeMachineAbi } from "@/lib/blockchain/machine-abi";
import { commitmentFor, deriveRolls } from "@/lib/fairness/rng";
import { resolveOutcome, DEFAULT_BANDS } from "@/lib/machine/engine";
import { demoStore, type DemoPull } from "@/lib/machine/demo-store";
import { cn, formatInt, shortAddress } from "@/lib/utils";

type Step = { label: string; value: string; ok: boolean | null; note?: string };

type Result =
  | { kind: "demo"; pull: DemoPull | null; steps: Step[]; outcome: string }
  | { kind: "tx"; receipt: TransactionReceipt; isLychee: boolean; settled: { pullId: string; token: string; amount: string; rarity: number }[] }
  | { kind: "error"; message: string };

async function verifyDemo(input: { serverSeed: string; clientSeed: string; nonce: number; commitment?: string; pull?: DemoPull }): Promise<Result> {
  const steps: Step[] = [];
  const c = await commitmentFor(input.serverSeed);
  steps.push({
    label: "sha256(serverSeed)",
    value: c,
    ok: input.commitment ? c === input.commitment : null,
    note: input.commitment ? (c === input.commitment ? "matches the commitment published before the pull" : `does NOT match published ${input.commitment}`) : "no published commitment to compare against",
  });
  const r = await deriveRolls(input.serverSeed, input.clientSeed, input.nonce);
  steps.push({ label: `hmac_sha256(serverSeed, "${input.clientSeed}:${input.nonce}")`, value: r.digest, ok: input.pull ? r.digest === input.pull.digest : null });
  steps.push({ label: "rarityRoll = u32(digest[0..4]) mod 10000", value: String(r.rarityRoll), ok: input.pull ? r.rarityRoll === input.pull.rarityRoll : null, note: `bands: legendary < ${DEFAULT_BANDS.legendary}, rare < ${DEFAULT_BANDS.legendary + DEFAULT_BANDS.rare}, else common` });
  steps.push({ label: "tokenRoll = u32(digest[4..8])", value: String(r.tokenRoll), ok: input.pull ? r.tokenRoll === input.pull.tokenRoll : null });
  let outcome = "";
  if (input.pull) {
    const o = await resolveOutcome({ serverSeed: input.serverSeed, clientSeed: input.clientSeed, nonce: input.nonce, inventory: input.pull.inventoryBefore });
    const ok = o.token.address.toLowerCase() === input.pull.token && o.rarity === input.pull.rarity;
    steps.push({
      label: `token = available[${o.rarity}][tokenRoll mod ${o.candidates.length}]`,
      value: `${formatInt(o.quantity)} ${o.token.symbol} (${RARITY_META[o.rarity].label})`,
      ok,
      note: "recomputed against the inventory snapshot taken before the pull",
    });
    outcome = ok ? `Verified: ${formatInt(o.quantity)} ${o.token.symbol}, ${RARITY_META[o.rarity].label}.` : "Mismatch: the recorded result does not follow from these inputs.";
  } else {
    const band = r.rarityRoll < DEFAULT_BANDS.legendary ? "legendary" : r.rarityRoll < DEFAULT_BANDS.legendary + DEFAULT_BANDS.rare ? "rare" : "common";
    outcome = `These inputs select a ${RARITY_META[band].label} capsule.`;
  }
  return { kind: "demo", pull: input.pull ?? null, steps, outcome };
}

async function verifyTx(hash: `0x${string}`): Promise<Result> {
  const client = createPublicClient({ chain: activeChain, transport: http() });
  try {
    const receipt = await client.getTransactionReceipt({ hash });
    const isLychee = !!MACHINE_ADDRESS && receipt.to?.toLowerCase() === MACHINE_ADDRESS.toLowerCase();
    const settled = receipt.logs
      .filter((l) => MACHINE_ADDRESS && l.address.toLowerCase() === MACHINE_ADDRESS.toLowerCase())
      .flatMap((l) => {
        try {
          const d = decodeEventLog({ abi: lycheeMachineAbi, data: l.data, topics: l.topics });
          if (d.eventName !== "PullSettled") return [];
          const a = d.args as { pullId: bigint; token: string; amount: bigint; rarity: number };
          return [{ pullId: a.pullId.toString(), token: a.token, amount: a.amount.toString(), rarity: Number(a.rarity) }];
        } catch {
          return [];
        }
      });
    return { kind: "tx", receipt, isLychee, settled };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    return { kind: "error", message: /could not be found|not found/i.test(msg) ? `No transaction with that hash on ${ACTIVE_NETWORK.name} (chain ${ACTIVE_NETWORK.chainId}).` : `The RPC could not be reached: ${msg.split("\n")[0]}` };
  }
}

export function Verifier() {
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("pull") ?? params.get("tx") ?? "");
  const [manual, setManual] = useState({ serverSeed: "", clientSeed: "", nonce: "0", commitment: "" });
  const [res, setRes] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (value: string) => {
    const v = value.trim();
    if (!v) return;
    setBusy(true);
    try {
      if (/^demo-[0-9a-f]{8}-\d+$/.test(v)) {
        const pull = demoStore.get().pulls.find((p) => p.id === v);
        if (!pull) setRes({ kind: "error", message: "That demo pull isn't in this browser. Demo history is stored locally — open the verifier in the browser that made the pull, or enter the seeds manually below." });
        else setRes(await verifyDemo({ serverSeed: pull.serverSeed, clientSeed: pull.clientSeed, nonce: pull.nonce, commitment: pull.commitment, pull }));
      } else if (isHash(v)) {
        setRes(await verifyTx(v as `0x${string}`));
      } else {
        setRes({ kind: "error", message: "Enter a demo pull ID (demo-xxxxxxxx-n) or a 32-byte transaction hash (0x…)." });
      }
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
          <span className="sr-only">Pull ID or transaction hash</span>
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-2" aria-hidden />
          <input className="input num h-11 pl-9" placeholder="demo-1a2b3c4d-0  or  0x… transaction hash" value={q} onChange={(e) => setQ(e.target.value)} />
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
        {res?.kind === "demo" && <DemoSteps res={res} />}
        {res?.kind === "tx" && <TxResult res={res} />}
      </div>

      <details className="card group p-5">
        <summary className="cursor-pointer list-none text-[14px] text-fg">
          <span className="mr-2 inline-block transition-transform group-open:rotate-90">›</span>
          Verify from raw seeds
        </summary>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {(["serverSeed", "commitment", "clientSeed", "nonce"] as const).map((k) => (
            <label key={k} className="flex flex-col gap-1.5">
              <span className="t-caption num">{k}{k === "commitment" ? " (optional)" : ""}</span>
              <input className="input num" value={manual[k]} onChange={(e) => setManual((m) => ({ ...m, [k]: e.target.value }))} />
            </label>
          ))}
        </div>
        <button
          className="btn btn-secondary btn-sm mt-4"
          onClick={async () => {
            try {
              setRes(await verifyDemo({ serverSeed: manual.serverSeed.trim(), clientSeed: manual.clientSeed, nonce: Number(manual.nonce) || 0, commitment: manual.commitment.trim() || undefined }));
            } catch {
              setRes({ kind: "error", message: "serverSeed must be hex." });
            }
          }}
        >
          Compute
        </button>
      </details>
    </div>
  );
}

function Mark({ ok }: { ok: boolean | null }) {
  if (ok === null) return <span className="inline-block h-4 w-4 rounded-full border border-line-2" aria-label="not compared" />;
  return ok ? <Check size={16} className="text-up" aria-label="matches" /> : <X size={16} className="text-crimson" aria-label="mismatch" />;
}

function DemoSteps({ res }: { res: Extract<Result, { kind: "demo" }> }) {
  const allOk = res.steps.every((s) => s.ok !== false);
  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
        <div className="flex items-center gap-2">
          <span className="tag border-gold/40 text-gold">Demo</span>
          {res.pull && <span className="num text-[13px] text-fg-1">{res.pull.id}</span>}
        </div>
        <span className={cn("text-[13.5px]", allOk ? "text-up" : "text-crimson")}>{res.outcome}</span>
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
      <p className="t-caption border-t border-line px-5 py-3">
        Computed in your browser with WebCrypto. Demo seeds come from Lychee&rsquo;s demo beacon — operator-provided, not independently random — and demo outcomes carry no value.
      </p>
    </div>
  );
}

function TxResult({ res }: { res: Extract<Result, { kind: "tx" }> }) {
  const r = res.receipt;
  const url = explorerTx(r.transactionHash);
  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
        <span className="tag">Onchain · read from RPC</span>
        <span className={cn("text-[13.5px]", r.status === "success" ? "text-up" : "text-crimson")}>{r.status === "success" ? "Transaction succeeded" : "Transaction reverted"}</span>
      </div>
      <dl className="grid gap-px bg-line sm:grid-cols-2">
        {[
          ["Hash", r.transactionHash],
          ["Block", formatInt(Number(r.blockNumber))],
          ["From", r.from],
          ["To", r.to ?? "contract creation"],
          ["Gas used", formatInt(Number(r.gasUsed))],
          ["Lychee machine", res.isLychee ? "Yes" : MACHINE_ADDRESS ? "No — not a Lychee pull" : "No Lychee machine deployed yet"],
        ].map(([k, v]) => (
          <div key={k} className="bg-bg-1 px-5 py-3">
            <dt className="t-caption">{k}</dt>
            <dd className="num mt-1 break-all text-[13px]">{v}</dd>
          </div>
        ))}
      </dl>
      {res.settled.length > 0 && (
        <ul className="border-t border-line px-5 py-3">
          {res.settled.map((s) => {
            const t = registryToken(s.token);
            return (
              <li key={s.pullId} className="text-[13.5px]">
                Pull #{s.pullId} settled: {t?.symbol ?? shortAddress(s.token)} · rarity {s.rarity}
              </li>
            );
          })}
        </ul>
      )}
      {url && (
        <a href={url} target="_blank" rel="noreferrer" className="link block border-t border-line px-5 py-3 text-[13px]">
          Open on the {ACTIVE_NETWORK.name} explorer
        </a>
      )}
    </div>
  );
}
