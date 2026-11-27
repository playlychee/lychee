"use client";

import Link from "next/link";
import { ArrowRight, Info, Lock, RefreshCw, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { formatUnits } from "viem";
import { useBalance, useConnection } from "wagmi";
import { ACTIVE_NETWORK } from "@/config/network";
import { GENESIS, PAID_PULLS_ENABLED, RARITIES, RARITY_META } from "@/config/machine";
import { REGISTRY } from "@/config/tokens";
import { useDemoMachine, type PullPhase } from "@/hooks/use-demo-machine";
import { useMarketMap } from "@/hooks/use-market";
import { activeChain } from "@/lib/blockchain/chains";
import { tierCapsules } from "@/lib/machine/engine";
import { demoStore } from "@/lib/machine/demo-store";
import { cn, formatInt, formatNumber, formatUsd, timeAgo } from "@/lib/utils";
import { TokenAvatar } from "@/components/markets/token-avatar";
import { Capsule } from "./capsule";
import { LycheeMachine, type MachinePhase } from "./lychee-machine";
import { OddsBar } from "./odds-bar";
import { Reveal } from "./reveal";

const STATUS: Record<PullPhase, string> = {
  idle: "Ready. A demo pull is free and transfers nothing.",
  waiting: "Requesting commitment and revealing seed…",
  mixing: "Outcome settled and verified. Mixing…",
  dispensing: "Dispensing your capsule…",
  opening: "Opening…",
  revealed: "Revealed. The result is recorded in your demo history.",
  error: "Pull failed.",
};

function machinePhase(p: PullPhase, open: boolean): MachinePhase {
  if (!open && (p === "idle" || p === "error")) return "closed";
  if (p === "waiting") return "waiting";
  if (p === "mixing") return "mixing";
  if (p === "dispensing" || p === "opening" || p === "revealed") return "dispensed";
  return "idle";
}

export function GenesisExperience({ layout = "full" }: { layout?: "full" | "feature" }) {
  const m = useDemoMachine();
  const market = useMarketMap();
  const priceUsd = market.hypeUsd ? Number(GENESIS.priceHype) * market.hypeUsd : null;
  const mp = machinePhase(m.phase, m.availability.open);

  const stage = (
    <div className="relative mx-auto w-full max-w-[460px]">
      <LycheeMachine
        phase={mp}
        result={m.result?.rarity ?? null}
        onCrank={m.availability.open ? m.pull : undefined}
        crankDisabled={m.busy || !m.availability.open}
      />
      <Reveal
        pull={m.result}
        phase={m.phase}
        market={m.result ? market.map.get(m.result.token) : undefined}
        hypeUsd={market.hypeUsd}
        onClose={m.reset}
        onSkip={m.skip}
      />
    </div>
  );

  const pullButton = (slot: string) => <PullControls m={m} priceUsd={priceUsd} slot={slot} />;

  if (layout === "feature") {
    return (
      <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
        <div className="relative">
          <div className="pointer-events-none absolute inset-x-[8%] bottom-[6%] top-[10%] rounded-full bg-[radial-gradient(closest-side,rgba(184,70,81,0.12),transparent)]" aria-hidden />
          {stage}
        </div>
        <div className="flex flex-col gap-6">
          <MachineHeader priceUsd={priceUsd} />
          <div className="card p-5">
            <div className="panel-title mb-3">Published odds</div>
            <OddsBar />
            <InventoryRows inventory={m.state?.inventory} compact />
          </div>
          <WalletRow />
          {pullButton("feature")}
          <Link href="/pool" className="link inline-flex w-fit items-center gap-1.5 text-[13.5px]">
            View the full reward pool <ArrowRight size={13} aria-hidden />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)_320px] xl:grid-cols-[280px_minmax(0,1fr)_340px]">
      {/* center first on mobile */}
      <section aria-label="Machine" className="order-1 lg:order-2">
        <div className="card relative overflow-hidden p-4 sm:p-6">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_42%,rgba(184,70,81,0.10),transparent_70%)]" aria-hidden />
          <div className="relative flex items-center justify-between">
            <div>
              <div className="panel-title">Machine 01</div>
              <h1 className="t-subtitle mt-1">{GENESIS.name}</h1>
            </div>
            <span className={cn("tag", m.availability.open ? "border-up/40 text-up" : "border-crimson/50 text-crimson")}>
              {m.availability.open ? "Open · Demo" : "Closed"}
            </span>
          </div>
          <div className="relative mt-2">{stage}</div>
          <div className="relative mt-2 lg:hidden">{pullButton("mobile")}</div>
        </div>
      </section>

      <aside aria-label="Machine details" className="order-2 flex flex-col gap-4 lg:order-3">
        <div className="card p-5">
          <MachineHeader priceUsd={priceUsd} small />
        </div>
        <div className="hidden lg:block">{pullButton("desktop")}</div>
        <div className="card p-5">
          <div className="flex items-center justify-between">
            <div className="panel-title">Published odds</div>
            <span className="t-caption">config v{GENESIS.configVersion}</span>
          </div>
          <OddsBar className="mt-3" />
          <InventoryRows inventory={m.state?.inventory} />
        </div>
        <WalletRow />
        <ClientSeed m={m} />
        <Link href="/fairness" className="card group flex items-center gap-3 p-4 transition-colors hover:border-line-2">
          <ShieldCheck size={18} className="text-fg-1" aria-hidden />
          <span className="flex-1">
            <span className="block text-[13.5px]">How outcomes are decided</span>
            <span className="t-caption">Commit → reveal → verify, step by step</span>
          </span>
          <ArrowRight size={14} className="text-fg-2 transition-transform group-hover:translate-x-0.5" aria-hidden />
        </Link>
      </aside>

      <aside aria-label="Machines and recent results" className="order-3 flex flex-col gap-4 lg:order-1">
        <div className="card p-5">
          <div className="panel-title">Machines</div>
          <div className="mt-3 flex items-center gap-3 border border-line-2 bg-bg-2 p-3" style={{ borderRadius: 2 }}>
            <Capsule rarity="rare" size={30} />
            <div className="min-w-0 flex-1">
              <div className="text-[13.5px]">{GENESIS.name}</div>
              <div className="t-caption">{REGISTRY.length} tokens · demo</div>
            </div>
            <span className={cn("h-1.5 w-1.5 rounded-full", m.availability.open ? "bg-up" : "bg-crimson")} aria-label={m.availability.open ? "open" : "closed"} />
          </div>
          <p className="t-caption mt-3">One machine, on purpose. New machines open only when they do something genuinely different.</p>
        </div>
        <RecentResults pulls={m.state?.pulls ?? []} />
        <Link href="/pool" className="card group flex items-center gap-3 p-4 transition-colors hover:border-line-2">
          <span className="flex-1">
            <span className="block text-[13.5px]">Reward pool</span>
            <span className="t-caption">Every token, price and allocation</span>
          </span>
          <ArrowRight size={14} className="text-fg-2" aria-hidden />
        </Link>
      </aside>
    </div>
  );
}

function MachineHeader({ priceUsd, small }: { priceUsd: number | null; small?: boolean }) {
  return (
    <div>
      {!small && <div className="eyebrow">Machine 01 · {ACTIVE_NETWORK.name}</div>}
      {!small && <h3 className="t-title mt-2">{GENESIS.name}</h3>}
      <dl className={cn("grid grid-cols-2 gap-px overflow-hidden border border-line bg-line", small ? "" : "mt-5")} style={{ borderRadius: 2 }}>
        <div className="bg-bg-1 p-3.5">
          <dt className="panel-title">Entry</dt>
          <dd className="mt-1.5 font-serif text-[24px] leading-none">Free demo</dd>
          <dd className="t-caption mt-1">No deposit · no transfer</dd>
        </div>
        <div className="bg-bg-1 p-3.5">
          <dt className="panel-title">Paid price</dt>
          <dd className="num mt-1.5 text-[15px] text-fg-1">{GENESIS.priceHype} HYPE</dd>
          <dd className="t-caption mt-1">{priceUsd ? `≈ ${formatUsd(priceUsd)} est. · ` : ""}not yet enabled</dd>
        </div>
        <div className="bg-bg-1 p-3.5">
          <dt className="panel-title">Tokens</dt>
          <dd className="num mt-1.5 text-[15px]">{REGISTRY.length} approved</dd>
          <dd className="t-caption mt-1">0 funded onchain</dd>
        </div>
        <div className="bg-bg-1 p-3.5">
          <dt className="panel-title">Network</dt>
          <dd className="mt-1.5 text-[15px]">{ACTIVE_NETWORK.name}</dd>
          <dd className="t-caption num mt-1">chain {ACTIVE_NETWORK.chainId}</dd>
        </div>
      </dl>
    </div>
  );
}

function InventoryRows({ inventory, compact }: { inventory?: Record<string, number>; compact?: boolean }) {
  return (
    <ul className={cn("mt-4 flex flex-col", compact ? "gap-2" : "gap-2.5")}>
      {[...RARITIES].reverse().map((r) => {
        const tokens = REGISTRY.filter((t) => t.rarity === r);
        const total = tokens.reduce((s, t) => s + t.demoCapsules, 0);
        const left = inventory ? tierCapsules(r, inventory) : total;
        return (
          <li key={r} className="flex items-center gap-3 text-[13px]">
            <Capsule rarity={r} size={18} />
            <span className="w-[74px]" style={{ color: r === "common" ? "var(--fg)" : RARITY_META[r].tone }}>
              {RARITY_META[r].label}
            </span>
            <span className="num text-fg">{(RARITY_META[r].bps / 100).toFixed(2)}%</span>
            <span className="t-caption ml-auto num">
              {tokens.length} tokens · {formatInt(left)}/{formatInt(total)} demo
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function WalletRow() {
  const { address, isConnected, chainId } = useConnection();
  const wrong = isConnected && chainId !== activeChain.id;
  const bal = useBalance({ address, chainId: activeChain.id, query: { enabled: !!address && !wrong } });
  return (
    <div className="flex items-center justify-between border border-line px-4 py-3 text-[13px]" style={{ borderRadius: 2 }}>
      <span className="text-fg-1">Wallet balance</span>
      <span className="num text-fg">
        {!isConnected
          ? <span className="text-fg-2">Not connected · not needed for demo</span>
          : wrong
            ? <span className="text-crimson">Wrong network</span>
            : bal.isLoading
              ? "…"
              : bal.data
                ? `${formatNumber(Number(formatUnits(bal.data.value, bal.data.decimals)), 5)} HYPE`
                : "RPC unavailable"}
      </span>
    </div>
  );
}

function PullControls({ m, priceUsd, slot }: { m: ReturnType<typeof useDemoMachine>; priceUsd: number | null; slot: string }) {
  return (
    <div className="flex flex-col gap-2.5">
      <button
        className="btn btn-crimson btn-lg w-full"
        onClick={m.pull}
        disabled={m.busy || !m.availability.open}
        aria-describedby={`pull-status-${slot}`}
      >
        {m.busy ? "Pulling…" : m.availability.open ? "Pull a demo capsule" : "Demo machine empty"}
      </button>
      <button className="btn btn-secondary w-full" disabled aria-describedby={`paid-note-${slot}`}>
        <Lock size={14} aria-hidden /> Paid pull · {GENESIS.priceHype} HYPE
      </button>
      <p id={`paid-note-${slot}`} className="t-caption flex gap-1.5">
        <Info size={13} className="mt-[2px] shrink-0" aria-hidden />
        {PAID_PULLS_ENABLED
          ? `Paid pulls settle onchain. Network gas is charged separately${priceUsd ? `; price ≈ ${formatUsd(priceUsd)} est.` : "."}`
          : "Paid pulls stay disabled until independent randomness, an audit, a funded inventory and legal review are in place."}
      </p>
      <div id={`pull-status-${slot}`} data-pull-status role="status" aria-live="polite" className={cn("border-l-2 px-3 py-1 text-[12.5px]", m.phase === "error" ? "border-crimson text-fg" : "border-line-2 text-fg-1")}>
        {m.phase === "error" ? m.error : STATUS[m.phase]}
        {!m.availability.open && m.phase !== "error" && (
          <button onClick={() => demoStore.reset()} className="link ml-2 inline-flex items-center gap-1">
            <RefreshCw size={11} aria-hidden /> Reset demo
          </button>
        )}
      </div>
    </div>
  );
}

function ClientSeed({ m }: { m: ReturnType<typeof useDemoMachine> }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="card p-4">
      <button className="flex w-full items-center justify-between text-left text-[13px]" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="text-fg-1">Your client seed</span>
        <span className="num text-[12px] text-fg-2">{open ? "hide" : m.clientSeed || "auto"}</span>
      </button>
      {open && (
        <div className="mt-3">
          <label htmlFor="client-seed" className="t-caption">
            Mixed with the committed server seed. Leave empty for a random seed, or type any text before pulling.
          </label>
          <input
            id="client-seed"
            className="input num mt-2"
            value={m.clientSeed}
            maxLength={64}
            disabled={m.busy}
            onChange={(e) => m.setClientSeed(e.target.value.replace(/[^\x20-\x7e]/g, ""))}
          />
          <p className="t-caption mt-2 num">session {m.state?.session.slice(0, 12)}… · next nonce {m.state?.nonce ?? 0}</p>
        </div>
      )}
    </div>
  );
}

function RecentResults({ pulls }: { pulls: import("@/lib/machine/demo-store").DemoPull[] }) {
  const market = useMarketMap();
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between">
        <div className="panel-title">Your recent results</div>
        <span className="tag border-gold/40 text-gold">Demo</span>
      </div>
      {pulls.length === 0 ? (
        <p className="t-caption mt-4">No pulls yet. Your demo results stay in this browser only.</p>
      ) : (
        <ul className="mt-3 flex flex-col">
          {pulls.slice(0, 6).map((p) => (
            <li key={p.id} className="flex items-center gap-2.5 border-b border-line py-2.5 last:border-0">
              <TokenAvatar src={market.map.get(p.token)?.imageUrl} symbol={p.symbol} size={22} />
              <span className="num text-[12.5px]">{formatInt(p.quantity)}</span>
              <span className="text-[12.5px] text-fg-1">{p.symbol}</span>
              <span className="ml-auto text-[11px]" style={{ color: p.rarity === "common" ? "var(--fg-2)" : RARITY_META[p.rarity].tone }}>
                {RARITY_META[p.rarity].label}
              </span>
              <span className="t-caption w-[46px] text-right">{timeAgo(p.at)}</span>
            </li>
          ))}
        </ul>
      )}
      {pulls.length > 0 && (
        <Link href="/portfolio" className="link mt-3 inline-block text-[12.5px]">
          All demo history
        </Link>
      )}
    </div>
  );
}
