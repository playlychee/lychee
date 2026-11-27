"use client";

import { RARITY_META, type Rarity } from "@/config/machine";
import { REGISTRY } from "@/config/tokens";
import { useMarketMap } from "@/hooks/use-market";
import { useDemoState } from "@/hooks/use-demo-machine";
import { freshDemoInventory, tierCapsules } from "@/lib/machine/engine";
import { formatInt, formatUsd } from "@/lib/utils";
import { Capsule } from "./capsule";
import { OddsBar } from "./odds-bar";

const ORDER: Rarity[] = ["legendary", "rare", "common"];

export function RarityDistribution() {
  const market = useMarketMap();
  const demo = useDemoState();
  const inv = demo?.inventory ?? freshDemoInventory();

  return (
    <div>
      <div className="card p-5 sm:p-7">
        <div className="flex items-baseline justify-between">
          <span className="panel-title">Genesis Machine · demo parameters</span>
          <span className="t-caption num">10,000 bps</span>
        </div>
        <OddsBar className="mt-5" height={14} />
      </div>
      <div className="mt-px grid gap-px overflow-hidden border border-line bg-line md:grid-cols-3" style={{ borderRadius: 2 }}>
        {ORDER.map((r) => {
          const tokens = REGISTRY.filter((t) => t.rarity === r);
          const values = tokens.map((t) => {
            const p = market.map.get(t.address)?.priceUsd;
            return p != null ? p * t.demoQuantity : null;
          });
          const known = values.filter((v): v is number => v != null);
          const total = tokens.reduce((s, t) => s + t.demoCapsules, 0);
          const left = tierCapsules(r, inv);
          return (
            <div key={r} className="flex flex-col bg-bg-1 p-6">
              <div className="flex items-center gap-3">
                <Capsule rarity={r} size={40} />
                <div>
                  <div className="font-serif text-[26px] leading-none" style={{ color: r === "common" ? "var(--fg)" : RARITY_META[r].tone }}>
                    {RARITY_META[r].label}
                  </div>
                  <div className="t-caption mt-1">{RARITY_META[r].description}</div>
                </div>
              </div>
              <div className="t-figure mt-6">{(RARITY_META[r].bps / 100).toFixed(2)}%</div>
              <dl className="mt-5 flex flex-col gap-2 border-t border-line pt-4 text-[13px]">
                <div className="flex justify-between gap-3">
                  <dt className="text-fg-1">Tokens</dt>
                  <dd className="text-right">{tokens.map((t) => t.symbol).join(", ")}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-fg-1">Per capsule</dt>
                  <dd className="num text-right">
                    {formatInt(Math.min(...tokens.map((t) => t.demoQuantity)))}–{formatInt(Math.max(...tokens.map((t) => t.demoQuantity)))} tokens
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-fg-1">Est. value range</dt>
                  <dd className="num text-right">{known.length ? `${formatUsd(Math.min(...known))} – ${formatUsd(Math.max(...known))}` : "Unavailable"}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-fg-1">Inventory</dt>
                  <dd className="num text-right">{formatInt(left)} / {formatInt(total)} demo · 0 funded</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-fg-1">Within tier</dt>
                  <dd className="text-right">Equal chance per available token</dd>
                </div>
              </dl>
            </div>
          );
        })}
      </div>
      <p className="t-caption mt-4 max-w-[760px]">
        These are demonstration parameters, not approved real-money odds. Value estimates move with the market and are never guaranteed. If any tier runs out, the machine closes rather than silently re-weighting the odds.
      </p>
    </div>
  );
}
