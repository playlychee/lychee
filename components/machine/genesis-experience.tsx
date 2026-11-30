"use client";

import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { formatUnits } from "viem";
import { useBalance, useConnection } from "wagmi";
import { ACTIVE_NETWORK } from "@/config/network";
import { GENESIS, MACHINE_ADDRESS, RARITIES, RARITY_META, type Rarity } from "@/config/machine";
import { registryToken, tokenImage } from "@/config/tokens";
import { useMarketMap } from "@/hooks/use-market";
import { useMounted } from "@/hooks/use-mounted";
import { usePaidMachine, type PaidPhase } from "@/hooks/use-paid-machine";
import type { OnchainMachine } from "@/hooks/use-onchain-machine";
import { activeChain } from "@/lib/blockchain/chains";
import { cn, formatInt, formatNumber, formatUsd, shortAddress, timeAgo } from "@/lib/utils";
import { useActivity } from "@/components/markets/activity-feed";
import { TokenAvatar } from "@/components/markets/token-avatar";
import { Capsule } from "./capsule";
import { LycheeMachine, type MachinePhase } from "./lychee-machine";
import { OddsBar } from "./odds-bar";
import { PaidControls } from "./paid-controls";
import { Reveal, type RevealResult } from "./reveal";

function machinePhase(p: PaidPhase, closed: boolean): MachinePhase {
  if (closed && (p === "idle" || p === "error" || p === "review")) return "closed";
  if (p === "signing" || p === "submitted" || p === "settling") return "waiting";
  if (p === "mixing") return "mixing";
  if (p === "dispensing" || p === "opening" || p === "revealed") return "dispensed";
  return "idle";
}

export function GenesisExperience({ layout = "full" }: { layout?: "full" | "feature" }) {
  const paid = usePaidMachine();
  const market = useMarketMap();
  const machine = paid.machine;
  const closed = !machine || machine.paused || !machine.isOpen || !machine.paidPullsEnabled;
  const priceUsd = machine && market.hypeUsd ? Number(formatUnits(machine.price, 18)) * market.hypeUsd : null;

  const result: RevealResult | null = paid.result
    ? {
        id: paid.result.id,
        rarity: paid.result.rarity,
        token: paid.result.token,
        symbol: paid.result.symbol,
        name: paid.result.name,
        quantity: Number(formatUnits(paid.result.amount, paid.result.decimals)),
        settleTx: paid.result.settleTx,
        requestTx: paid.result.requestTx,
      }
    : null;

  if (!MACHINE_ADDRESS) {
    return (
      <div className="card p-8 text-center">
        <p className="font-serif text-[24px]">No machine on {ACTIVE_NETWORK.name}.</p>
        <p className="t-label mt-2">Set NEXT_PUBLIC_MACHINE_ADDRESS for this network.</p>
      </div>
    );
  }

  const stage = (
    <div className="relative mx-auto w-full max-w-[460px]">
      <LycheeMachine
        phase={machinePhase(paid.phase, closed)}
        result={result?.rarity ?? null}
        onCrank={paid.blocker ? undefined : paid.review}
        crankDisabled={!!paid.blocker || paid.busy}
      />
      <Reveal
        result={result}
        phase={paid.phase}
        market={result ? market.map.get(result.token.toLowerCase()) : undefined}
        hypeUsd={market.hypeUsd}
        onClose={paid.reset}
        onSkip={paid.skip}
        onClaim={paid.result ? () => paid.claimReward(paid.result!.token) : undefined}
        claim={paid.claim && paid.result && paid.claim.token === paid.result.token ? paid.claim : null}
      />
    </div>
  );

  const odds = machine ? { legendary: machine.legendaryBps, rare: machine.rareBps, common: machine.commonBps } : undefined;
  const controls = (slot: string) => <PaidControls p={paid} hypeUsd={market.hypeUsd} slot={slot} />;
  const statusTag = (
    <span className={cn("tag", machine && !closed ? "border-up/40 text-up" : "border-crimson/50 text-crimson")}>
      {!machine ? "Reading…" : machine.paused ? "Paused" : !machine.paidPullsEnabled ? "Opening soon" : machine.isOpen ? "Open" : "Restocking"}
    </span>
  );

  if (layout === "feature") {
    return (
      <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
        <div className="relative">
          <div className="pointer-events-none absolute inset-x-[8%] bottom-[6%] top-[10%] rounded-full bg-[radial-gradient(closest-side,rgba(184,70,81,0.12),transparent)]" aria-hidden />
          {stage}
        </div>
        <div className="flex flex-col gap-6">
          <MachineHeader priceUsd={priceUsd} machine={machine} />
          <div className="card p-5">
            <div className="panel-title mb-3">Published odds · onchain</div>
            <OddsBar bps={odds} />
            <OnchainInventory machine={machine} />
          </div>
          <WalletRow />
          {controls("feature")}
          <Link href="/pool" className="link inline-flex w-fit items-center gap-1.5 text-[13.5px]">
            View the full reward pool <ArrowRight size={13} aria-hidden />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)_320px] xl:grid-cols-[280px_minmax(0,1fr)_340px]">
      <section aria-label="Machine" className="order-1 lg:order-2">
        <div className="card relative overflow-hidden p-4 sm:p-6">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_42%,rgba(184,70,81,0.10),transparent_70%)]" aria-hidden />
          <div className="relative flex items-center justify-between">
            <div>
              <div className="panel-title">Machine 01</div>
              <h1 className="t-subtitle mt-1">{GENESIS.name}</h1>
            </div>
            {statusTag}
          </div>
          <div className="relative mt-2">{stage}</div>
          <div className="relative mt-2 lg:hidden">{controls("mobile")}</div>
        </div>
      </section>

      <aside aria-label="Machine details" className="order-2 flex flex-col gap-4 lg:order-3">
        <div className="card p-5">
          <MachineHeader priceUsd={priceUsd} small machine={machine} />
        </div>
        <div className="hidden lg:block">{controls("desktop")}</div>
        <div className="card p-5">
          <div className="flex items-center justify-between">
            <div className="panel-title">Published odds</div>
            <span className="t-caption">config v{machine?.configVersion ?? "…"}</span>
          </div>
          <OddsBar className="mt-3" bps={odds} />
          <OnchainInventory machine={machine} />
        </div>
        <WalletRow />
        <Link href="/fairness" className="card group flex items-center gap-3 p-4 transition-colors hover:border-line-2">
          <ShieldCheck size={18} className="text-fg-1" aria-hidden />
          <span className="flex-1">
            <span className="block text-[13.5px]">How outcomes are decided</span>
            <span className="t-caption">Commit → request → reveal → verify</span>
          </span>
          <ArrowRight size={14} className="text-fg-2 transition-transform group-hover:translate-x-0.5" aria-hidden />
        </Link>
      </aside>

      <aside aria-label="Machines and recent pulls" className="order-3 flex flex-col gap-4 lg:order-1">
        <div className="card p-5">
          <div className="panel-title">Machines</div>
          <div className="mt-3 flex items-center gap-3 border border-line-2 bg-bg-2 p-3" style={{ borderRadius: 2 }}>
            <Capsule rarity="rare" size={30} />
            <div className="min-w-0 flex-1">
              <div className="text-[13.5px]">{GENESIS.name}</div>
              <div className="t-caption">{machine ? `${machine.rewards.filter((r) => r.active && r.capsules > 0).length} tokens funded` : "reading…"}</div>
            </div>
            <span className={cn("h-1.5 w-1.5 rounded-full", machine && !closed ? "bg-up" : "bg-crimson")} aria-label={machine && !closed ? "open" : "closed"} />
          </div>
          <p className="t-caption mt-3">One machine, on purpose. New machines open only when they do something genuinely different.</p>
        </div>
        <RecentPulls />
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

function MachineHeader({ priceUsd, small, machine }: { priceUsd: number | null; small?: boolean; machine: OnchainMachine | null }) {
  const funded = machine ? machine.rewards.filter((r) => r.active && r.capsules > 0).length : null;
  const capsules = machine ? machine.tierCapsules.common + machine.tierCapsules.rare + machine.tierCapsules.legendary : null;
  return (
    <div>
      {!small && <div className="eyebrow">Machine 01 · {ACTIVE_NETWORK.name}</div>}
      {!small && <h3 className="t-title mt-2">{GENESIS.name}</h3>}
      <dl className={cn("grid grid-cols-2 gap-px overflow-hidden border border-line bg-line", small ? "" : "mt-5")} style={{ borderRadius: 2 }}>
        <div className="bg-bg-1 p-3.5">
          <dt className="panel-title">Price</dt>
          <dd className="num mt-1.5 text-[18px] leading-none">{machine ? `${formatNumber(Number(formatUnits(machine.price, 18)), 6)} HYPE` : "…"}</dd>
          <dd className="t-caption mt-1">{priceUsd ? `≈ ${formatUsd(priceUsd)} est. · ` : ""}+ network fee</dd>
        </div>
        <div className="bg-bg-1 p-3.5">
          <dt className="panel-title">Status</dt>
          <dd className="mt-1.5 text-[15px]">{!machine ? "…" : machine.paused ? "Paused" : !machine.paidPullsEnabled ? "Opening soon" : machine.isOpen ? "Open" : "Restocking"}</dd>
          <dd className="t-caption mt-1">{machine ? `${machine.pendingPulls} pending settlement${machine.pendingPulls === 1 ? "" : "s"}` : ""}</dd>
        </div>
        <div className="bg-bg-1 p-3.5">
          <dt className="panel-title">Inventory</dt>
          <dd className="num mt-1.5 text-[15px]">{capsules ?? "…"} capsules</dd>
          <dd className="t-caption mt-1">{funded != null ? `${funded} of ${machine!.rewards.length} tokens funded` : ""}</dd>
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

function OnchainInventory({ machine }: { machine: OnchainMachine | null }) {
  if (!machine) return <div className="ghost mt-4 h-16 w-full" />;
  const order: Rarity[] = ["legendary", "rare", "common"];
  const bps = { legendary: machine.legendaryBps, rare: machine.rareBps, common: machine.commonBps };
  return (
    <ul className="mt-4 flex flex-col gap-2.5">
      {order.map((r) => {
        const funded = machine.rewards.filter((w) => w.rarity === r && w.active && w.capsules > 0);
        return (
          <li key={r} className="flex items-center gap-3 text-[13px]">
            <Capsule rarity={r} size={18} />
            <span className="w-[74px]" style={{ color: r === "common" ? "var(--fg)" : RARITY_META[r].tone }}>
              {RARITY_META[r].label}
            </span>
            <span className="num text-fg">{(bps[r] / 100).toFixed(2)}%</span>
            <span className="t-caption ml-auto num">
              {funded.length} tokens · {formatInt(machine.tierCapsules[r])} capsules
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function WalletRow() {
  const mounted = useMounted();
  const { address, isConnected, chainId } = useConnection();
  const wrong = isConnected && chainId !== activeChain.id;
  const bal = useBalance({ address, chainId: activeChain.id, query: { enabled: !!address && !wrong } });
  return (
    <div className="flex items-center justify-between border border-line px-4 py-3 text-[13px]" style={{ borderRadius: 2 }}>
      <span className="text-fg-1">Wallet balance</span>
      <span className="num text-fg">
        {!mounted || !isConnected ? (
          <span className="text-fg-2">Connect a wallet to pull</span>
        ) : wrong ? (
          <span className="text-crimson">Wrong network</span>
        ) : bal.isLoading ? (
          "…"
        ) : bal.data ? (
          `${formatNumber(Number(formatUnits(bal.data.value, bal.data.decimals)), 5)} HYPE`
        ) : (
          "RPC unavailable"
        )}
      </span>
    </div>
  );
}

/** The latest settled pulls from the contract's PullSettled events. */
function RecentPulls() {
  const { data, isLoading } = useActivity();
  const market = useMarketMap();
  const events = data?.status === "ok" ? data.events.slice(0, 6) : [];
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between">
        <div className="panel-title">Recent pulls</div>
        <span className="tag border-up/40 text-up">Onchain</span>
      </div>
      {isLoading ? (
        <div className="ghost mt-4 h-24 w-full" />
      ) : events.length === 0 ? (
        <p className="t-caption mt-4">No settled pulls yet. Yours could be the first.</p>
      ) : (
        <ul className="mt-3 flex flex-col">
          {events.map((e) => {
            const t = registryToken(e.token);
            const rarity = RARITIES[e.rarity] ?? "common";
            return (
              <li key={e.txHash + e.pullId} className="flex items-center gap-2.5 border-b border-line py-2.5 last:border-0">
                <TokenAvatar src={tokenImage(e.token, market.map.get(e.token.toLowerCase())?.imageUrl)} symbol={t?.symbol ?? "?"} size={22} />
                <span className="text-[12.5px] text-fg-1">{t?.symbol ?? shortAddress(e.token)}</span>
                <span className="ml-auto text-[11px]" style={{ color: rarity === "common" ? "var(--fg-2)" : RARITY_META[rarity].tone }}>
                  {RARITY_META[rarity].label}
                </span>
                <span className="t-caption w-[54px] text-right">{e.timestamp ? timeAgo(e.timestamp) : shortAddress(e.player, 4, 2)}</span>
              </li>
            );
          })}
        </ul>
      )}
      <Link href="/activity" className="link mt-3 inline-block text-[12.5px]">
        All activity
      </Link>
    </div>
  );
}
