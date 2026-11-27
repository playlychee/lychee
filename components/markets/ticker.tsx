"use client";

import Link from "next/link";
import { REGISTRY } from "@/config/tokens";
import { useMarket } from "@/hooks/use-market";
import { cn, formatPct, formatUsd, trendOf } from "@/lib/utils";
import { TokenAvatar } from "./token-avatar";

/**
 * Thin ecosystem ticker. Manually scrollable (no auto-marquee), real data only.
 * Shows HYPE plus Lychee's approved registry tokens, priced by Montra.
 */
export function Ticker() {
  const { data, isLoading, isError } = useMarket();
  const ok = data?.status === "ok" ? data.data : null;

  return (
    <div className="relative h-9 border-b border-line bg-bg" role="region" aria-label="Elysium token prices">
      <div className="edge-fade-x no-scrollbar flex h-full items-center overflow-x-auto">
        <div className="flex h-full shrink-0 items-center gap-1 px-3">
          <span className="eyebrow shrink-0 pr-2 text-fg-2">Elysium</span>
          {ok && ok.hypeUsd != null && (
            <span className="flex h-full shrink-0 items-center gap-2 border-l border-line px-3 text-[12.5px]">
              <span className="font-medium text-fg">HYPE</span>
              <span className="num text-fg-1">{formatUsd(ok.hypeUsd)}</span>
            </span>
          )}
          {ok
            ? ok.registry.map((t) => {
                const tr = trendOf(t.change24hPct);
                return (
                  <Link
                    key={t.address}
                    href={`/pool#${t.symbol.toLowerCase()}`}
                    className="flex h-full shrink-0 items-center gap-2 border-l border-line px-3 text-[12.5px] transition-colors hover:bg-bg-1"
                  >
                    <TokenAvatar src={t.imageUrl} symbol={t.symbol} size={16} />
                    <span className="font-medium text-fg">{t.symbol}</span>
                    <span className="num text-fg-1">{formatUsd(t.priceUsd)}</span>
                    <span className={cn("num", tr === "up" ? "text-up" : tr === "down" ? "text-down" : "text-fg-2")}>
                      {formatPct(t.change24hPct, 1)}
                    </span>
                  </Link>
                );
              })
            : isLoading
              ? REGISTRY.slice(0, 8).map((t) => (
                  <span key={t.address} className="flex h-full shrink-0 items-center gap-2 border-l border-line px-3">
                    <span className="ghost h-3 w-24" />
                  </span>
                ))
              : (
                  <span className="border-l border-line px-3 text-[12.5px] text-fg-2" role="status">
                    Market data unavailable{isError ? "" : data?.status === "unavailable" ? " — Montra API did not respond" : ""}. No prices are shown rather than stale ones.
                  </span>
                )}
        </div>
      </div>
    </div>
  );
}
