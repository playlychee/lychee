"use client";

import Link from "next/link";
import { REGISTRY, tokenImage } from "@/config/tokens";
import { useMarket } from "@/hooks/use-market";
import { cn, formatPct, formatUsd, trendOf } from "@/lib/utils";
import { TokenAvatar } from "./token-avatar";

/**
 * Thin ecosystem ticker, real data only. Scrolls continuously (two copies, CSS
 * marquee); pauses on hover/focus and stays still under prefers-reduced-motion.
 * Shows HYPE plus Lychee's approved registry tokens, priced by Montra.
 */
export function Ticker() {
  const { data, isLoading, isError } = useMarket();
  const ok = data?.status === "ok" ? data.data : null;

  const items = (copy: number) => {
    if (!ok) return null;
    const dup = copy > 0;
    return (
      <div className={cn("flex h-full shrink-0 items-center", dup && "ticker-dup")} aria-hidden={dup || undefined}>
        {ok.hypeUsd != null && (
          <span className="flex h-full shrink-0 items-center gap-2 border-l border-line px-3 text-[12.5px]">
            <span className="font-medium text-fg">HYPE</span>
            <span className="num text-fg-1">{formatUsd(ok.hypeUsd)}</span>
          </span>
        )}
        {ok.registry.map((t) => {
          const tr = trendOf(t.change24hPct);
          return (
            <Link
              key={t.address}
              href={`/pool#${t.symbol.toLowerCase()}`}
              tabIndex={dup ? -1 : undefined}
              className="flex h-full shrink-0 items-center gap-2 border-l border-line px-3 text-[12.5px] transition-colors hover:bg-bg-1"
            >
              <TokenAvatar src={tokenImage(t.address, t.imageUrl)} symbol={t.symbol} size={16} />
              <span className="font-medium text-fg">{t.symbol}</span>
              <span className="num text-fg-1">{formatUsd(t.priceUsd)}</span>
              <span className={cn("num", tr === "up" ? "text-up" : tr === "down" ? "text-down" : "text-fg-2")}>
                {formatPct(t.change24hPct, 1)}
              </span>
            </Link>
          );
        })}
      </div>
    );
  };

  return (
    <div className="ticker relative flex h-9 items-center border-b border-line bg-bg" role="region" aria-label="Elysium token prices">
      <span className="eyebrow shrink-0 pl-3 pr-3 text-fg-2">Elysium</span>
      <div className="edge-fade-x no-scrollbar flex h-full min-w-0 flex-1 items-center overflow-x-auto">
        {ok ? (
          <div
            className="ticker-track flex h-full w-max items-center"
            style={{ ["--ticker-duration" as string]: `${Math.max(30, (ok.registry.length + 1) * 4)}s` }}
          >
            {items(0)}
            {items(1)}
          </div>
        ) : isLoading ? (
          <div className="flex h-full shrink-0 items-center">
            {REGISTRY.slice(0, 8).map((t) => (
              <span key={t.address} className="flex h-full shrink-0 items-center gap-2 border-l border-line px-3">
                <span className="ghost h-3 w-24" />
              </span>
            ))}
          </div>
        ) : (
          <span className="border-l border-line px-3 text-[12.5px] text-fg-2" role="status">
            Market data unavailable{isError ? "" : data?.status === "unavailable" ? " — Montra API did not respond" : ""}. No prices are shown rather than stale ones.
          </span>
        )}
      </div>
    </div>
  );
}
