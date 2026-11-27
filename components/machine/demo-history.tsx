"use client";

import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { RARITIES, RARITY_META } from "@/config/machine";
import { useDemoState } from "@/hooks/use-demo-machine";
import { useMarketMap } from "@/hooks/use-market";
import { useMounted } from "@/hooks/use-mounted";
import { demoStore, type DemoPull } from "@/lib/machine/demo-store";
import { formatInt, formatUsd, shortAddress, timeAgo } from "@/lib/utils";
import { TokenAvatar } from "@/components/markets/token-avatar";
import { Capsule } from "./capsule";

export function RarityBreakdown({ pulls }: { pulls: DemoPull[] }) {
  const counts = RARITIES.map((r) => ({ r, n: pulls.filter((p) => p.rarity === r).length }));
  const total = pulls.length || 1;
  return (
    <div className="grid grid-cols-3 gap-px overflow-hidden border border-line bg-line" style={{ borderRadius: 2 }}>
      {[...counts].reverse().map(({ r, n }) => (
        <div key={r} className="bg-bg-1 p-4">
          <div className="flex items-center gap-2">
            <Capsule rarity={r} size={16} />
            <span className="text-[12.5px]" style={{ color: r === "common" ? "var(--fg-1)" : RARITY_META[r].tone }}>
              {RARITY_META[r].label}
            </span>
          </div>
          <div className="t-figure mt-3 text-[30px]">{n}</div>
          <div className="t-caption num">
            {pulls.length ? ((n / total) * 100).toFixed(1) : "0.0"}% observed · {(RARITY_META[r].bps / 100).toFixed(0)}% published
          </div>
        </div>
      ))}
    </div>
  );
}

export function DemoHistory({ limit, showBreakdown = false }: { limit?: number; showBreakdown?: boolean }) {
  const mounted = useMounted();
  const state = useDemoState();
  const market = useMarketMap();
  const pulls = mounted && state ? state.pulls : [];
  const shown = limit ? pulls.slice(0, limit) : pulls;

  if (!mounted) return <div className="ghost h-24 w-full" />;

  return (
    <div className="flex flex-col gap-6">
      {showBreakdown && <RarityBreakdown pulls={pulls} />}
      {pulls.length === 0 ? (
        <div className="border border-dashed border-line-2 px-6 py-10 text-center" style={{ borderRadius: 2 }}>
          <p className="font-serif text-[22px]">No demo pulls yet.</p>
          <p className="t-label mt-2">
            Try the <Link href="/play" className="link">Genesis Machine</Link> — demo results stay in this browser and are never counted as real activity.
          </p>
        </div>
      ) : (
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[760px] text-[13.5px]">
            <thead>
              <tr className="border-b border-line text-left">
                {["Pull", "Reward", "Amount", "Rarity", "Est. value now", "Wallet", "Time", ""].map((h) => (
                  <th key={h} scope="col" className="h-10 px-3 font-normal t-caption">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((p) => {
                const m = market.map.get(p.token);
                return (
                  <tr key={p.id} className="h-12 border-b border-line/60">
                    <td className="num px-3 text-fg-1">{p.id}</td>
                    <td className="px-3">
                      <span className="flex items-center gap-2">
                        <TokenAvatar src={m?.imageUrl} symbol={p.symbol} size={20} />
                        {p.symbol}
                      </span>
                    </td>
                    <td className="num px-3">{formatInt(p.quantity)}</td>
                    <td className="px-3" style={{ color: p.rarity === "common" ? "var(--fg-1)" : RARITY_META[p.rarity].tone }}>{RARITY_META[p.rarity].label}</td>
                    <td className="num px-3 text-fg-1">{m?.priceUsd != null ? `≈ ${formatUsd(m.priceUsd * p.quantity)}` : "—"}</td>
                    <td className="num px-3 text-fg-2">{p.wallet ? shortAddress(p.wallet) : "—"}</td>
                    <td className="px-3 text-fg-2">{timeAgo(p.at)}</td>
                    <td className="px-3 text-right">
                      <Link href={`/fairness?pull=${p.id}`} className="link text-[12.5px]">
                        Verify
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {pulls.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="t-caption">
            Showing {shown.length} of {pulls.length} demo pulls. Demo rewards carry no value and cannot be claimed.
          </p>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => {
              if (confirm("Reset your demo history and refill the demo machine? This only affects this browser.")) demoStore.reset();
            }}
          >
            <RefreshCw size={13} aria-hidden /> Reset demo
          </button>
        </div>
      )}
    </div>
  );
}
