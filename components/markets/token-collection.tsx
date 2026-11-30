"use client";

import { ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import { useRef } from "react";
import { RARITY_META } from "@/config/machine";
import { REGISTRY, tokenImage, tokenMarket } from "@/config/tokens";
import { useMarketMap } from "@/hooks/use-market";
import { useInventoryView } from "@/hooks/use-inventory";
import { cn, formatInt, formatPct, formatUsd, trendOf, formatQty } from "@/lib/utils";
import { Capsule } from "@/components/machine/capsule";
import { Sparkline } from "./sparkline";
import { StockBadge } from "./stock-note";
import { TokenAvatar } from "./token-avatar";

const ORDER = { legendary: 0, rare: 1, common: 2 } as const;

/** "Inside the machine" — a horizontally scrolling, curated collection. */
export function TokenCollection() {
  const market = useMarketMap();
  const view = useInventoryView();
  const scroller = useRef<HTMLDivElement>(null);
  const tokens = [...REGISTRY].sort((a, b) => ORDER[a.rarity] - ORDER[b.rarity]);

  const scrollBy = (dir: 1 | -1) => {
    const el = scroller.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: "smooth" });
  };

  return (
    <div>
      <div className="mb-5 flex items-center justify-end gap-1.5">
        <button className="btn btn-secondary btn-sm px-2" onClick={() => scrollBy(-1)} aria-label="Scroll collection left">
          <ChevronLeft size={15} />
        </button>
        <button className="btn btn-secondary btn-sm px-2" onClick={() => scrollBy(1)} aria-label="Scroll collection right">
          <ChevronRight size={15} />
        </button>
      </div>
      <div
        ref={scroller}
        className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6 xl:mx-0 xl:px-0"
        role="list"
        aria-label="Reward tokens"
      >
        {tokens.map((t) => {
          const m = market.map.get(t.address);
          const tr = trendOf(m?.change24hPct);
          const inv = view.get(t.address);
          const left = inv.capsules;
          return (
            <article
              key={t.address}
              role="listitem"
              className="group relative flex w-[232px] shrink-0 snap-start flex-col border border-line bg-bg-1 transition-colors hover:border-line-2 sm:w-[252px]"
              style={{ borderRadius: 2 }}
            >
              <div className="relative aspect-[5/4] overflow-hidden border-b border-line bg-[radial-gradient(80%_70%_at_50%_40%,#1a1d1a,#0b0c0b)]">
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="relative">
                    <div className="absolute -inset-6 rounded-full bg-[radial-gradient(closest-side,rgba(240,239,231,0.08),transparent)]" aria-hidden />
                    <TokenAvatar src={tokenImage(t.address, m?.imageUrl)} symbol={t.symbol} size={96} className="relative shadow-[0_18px_40px_rgba(0,0,0,0.6)] transition-transform duration-500 group-hover:scale-[1.03]" />
                  </div>
                </div>
                <div className="absolute left-3 top-3 flex items-center gap-1.5">
                  <Capsule rarity={t.rarity} size={14} />
                  <span className="text-[11px]" style={{ color: t.rarity === "common" ? "var(--fg-1)" : RARITY_META[t.rarity].tone }}>
                    {RARITY_META[t.rarity].label}
                  </span>
                  <StockBadge t={t} className="py-0 text-[10px]" />
                </div>
                <a
                  href={tokenMarket(t.address).url}
                  target="_blank"
                  rel="noreferrer"
                  className="absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center text-fg-2 transition-colors hover:text-fg"
                  aria-label={`${t.symbol} market on ${tokenMarket(t.address).name}`}
                >
                  <ArrowUpRight size={14} />
                </a>
              </div>
              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="truncate font-serif text-[22px] leading-none">{t.name}</h3>
                  <span className="num text-[11px] text-fg-2">{t.symbol}</span>
                </div>
                <div className="mt-3 flex items-baseline justify-between">
                  <span className="num text-[14px]">{market.isLoading ? <span className="ghost inline-block h-3 w-16" /> : formatUsd(m?.priceUsd)}</span>
                  <span className={cn("num text-[12px]", tr === "up" ? "text-up" : tr === "down" ? "text-down" : "text-fg-2")}>{formatPct(m?.change24hPct, 1)}</span>
                </div>
                <Sparkline address={t.address} className="mt-2" height={28} />
                <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-line pt-3 text-[12px]">
                  <div>
                    <dt className="t-caption">Per capsule</dt>
                    <dd className="num text-fg">{formatQty(inv.perCapsule || t.quantity)}</dd>
                  </div>
                  <div className="text-right">
                    <dt className="t-caption">Inventory</dt>
                    <dd className="num text-fg">{left > 0 ? formatInt(left) : "not funded"}</dd>
                  </div>
                </dl>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
