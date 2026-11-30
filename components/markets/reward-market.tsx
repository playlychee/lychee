"use client";

import { ArrowDown, ArrowUp, ArrowUpRight, Search } from "lucide-react";
import { useState } from "react";
import { RARITY_META, type Rarity } from "@/config/machine";
import { REGISTRY, tokenImage, tokenMarket } from "@/config/tokens";
import { useMarketMap } from "@/hooks/use-market";
import { useInventoryView } from "@/hooks/use-inventory";
import { filterTokens, type Filter } from "@/lib/machine/filters";
import { cn, formatInt, formatPct, formatUsd, shortAddress, trendOf, formatQty } from "@/lib/utils";
import { Capsule } from "@/components/machine/capsule";
import { Sparkline } from "./sparkline";
import { StockBadge, StockDisclosure } from "./stock-note";
import { TokenAvatar } from "./token-avatar";

type SortKey = "rank" | "price" | "change" | "rarity" | "inventory" | "odds";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All rewards" },
  { key: "common", label: "Common" },
  { key: "rare", label: "Rare" },
  { key: "legendary", label: "Legendary" },
  { key: "available", label: "Available" },
  { key: "unavailable", label: "Temporarily unavailable" },
];

const RANK: Record<Rarity, number> = { legendary: 0, rare: 1, common: 2 };

export function RewardMarket({ limit, withSparklines = true }: { limit?: number; withSparklines?: boolean }) {
  const market = useMarketMap();
  const view = useInventoryView();
  const inv = Object.fromEntries(REGISTRY.map((t) => [t.address.toLowerCase(), view.get(t.address).capsules]));
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "rank", dir: 1 });

  // 14 rows: cheap enough to derive every render, and always in sync with live inventory.
  const rows = (() => {
    const mcapRank = [...REGISTRY]
      .sort((a, b) => (market.map.get(b.address)?.marketCapUsd ?? 0) - (market.map.get(a.address)?.marketCapUsd ?? 0))
      .map((t) => t.address);
    const list = filterTokens(REGISTRY, filter, query, inv).map((t) => ({
      t,
      m: market.map.get(t.address.toLowerCase()),
      rank: mcapRank.indexOf(t.address) + 1,
      left: inv[t.address.toLowerCase()] ?? 0,
      odds: view.get(t.address).oddsBps,
      qty: view.get(t.address).perCapsule || t.quantity,
      listed: view.get(t.address).listed,
    }));
    const val = (r: (typeof list)[number]): number => {
      switch (sort.key) {
        case "price": return r.m?.priceUsd ?? -1;
        case "change": return r.m?.change24hPct ?? -Infinity;
        case "rarity": return RANK[r.t.rarity];
        case "inventory": return r.left;
        case "odds": return r.odds;
        default: return r.rank;
      }
    };
    return list.sort((a, b) => (val(a) - val(b)) * sort.dir);
  })();

  const shown = limit ? rows.slice(0, limit) : rows;

  const head = (key: SortKey, label: string, className?: string) => {
    const active = sort.key === key;
    return (
      <th scope="col" className={cn("h-10 px-3 text-left font-normal", className)} aria-sort={active ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
        <button
          className={cn("inline-flex items-center gap-1 t-caption transition-colors hover:text-fg", active && "text-fg")}
          onClick={() => setSort((s) => ({ key, dir: s.key === key ? ((s.dir * -1) as 1 | -1) : key === "rank" || key === "rarity" ? 1 : -1 }))}
        >
          {label}
          {active && (sort.dir === 1 ? <ArrowUp size={11} aria-hidden /> : <ArrowDown size={11} aria-hidden />)}
        </button>
      </th>
    );
  };

  return (
    <div>
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="no-scrollbar -mx-4 min-w-0 overflow-x-auto px-4 md:mx-0 md:px-0">
          <div className="seg" role="group" aria-label="Filter rewards">
            {FILTERS.map((f) => (
              <button key={f.key} aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>
                {f.label}
              </button>
            ))}
          </div>
        </div>
        <label className="relative block shrink-0 md:w-[240px]">
          <span className="sr-only">Search rewards</span>
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-2" aria-hidden />
          <input className="input pl-9" placeholder="Search token, symbol or address" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      </div>

      {market.unavailable && (
        <p role="status" className="mt-4 border border-line px-3 py-2 text-[12.5px] text-fg-1" style={{ borderRadius: 2 }}>
          Market data is unavailable right now. Prices are hidden rather than shown stale; allocations and odds are unaffected.
        </p>
      )}

      {/* desktop table */}
      <div className="relative mt-5 hidden overflow-x-auto md:block">
        <table className="w-full min-w-[920px] border-collapse text-[14px]">
          <thead>
            <tr className="border-b border-line">
              {head("rank", "#", "w-12")}
              <th scope="col" className="h-10 px-3 text-left font-normal t-caption">Token</th>
              {head("rarity", "Rarity")}
              {head("price", "Price")}
              {head("change", "24h")}
              {withSparklines && <th scope="col" className="h-10 w-[110px] px-3 text-left font-normal t-caption">48h</th>}
              <th scope="col" className="h-10 px-3 text-right font-normal t-caption">Per capsule</th>
              {head("odds", "Chance", "text-right")}
              {head("inventory", "Inventory", "text-right")}
              <th scope="col" className="h-10 px-3 text-right font-normal t-caption"><span className="sr-only">Market</span></th>
            </tr>
          </thead>
          <tbody>
            {shown.map(({ t, m, rank, left, odds, qty, listed }) => {
              const tr = trendOf(m?.change24hPct);
              return (
                <tr key={t.address} id={t.symbol.toLowerCase()} className="h-16 scroll-mt-28 border-b border-line/60 transition-colors hover:bg-bg-1">
                  <td className="num px-3 text-fg-2">{market.isLoading ? "…" : rank || "—"}</td>
                  <td className="px-3">
                    <div className="flex items-center gap-3">
                      <TokenAvatar src={tokenImage(t.address, m?.imageUrl)} symbol={t.symbol} size={36} />
                      <div className="min-w-0">
                        <div className="truncate text-[15px] leading-6">{t.name}</div>
                        <div className="t-caption num flex items-center gap-2">
                          {t.symbol} · {shortAddress(t.address, 6, 4)}
                          <StockBadge t={t} className="py-0 text-[10px]" />
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-3">
                    <span className="inline-flex items-center gap-2 text-[13px]" style={{ color: t.rarity === "common" ? "var(--fg-1)" : RARITY_META[t.rarity].tone }}>
                      <Capsule rarity={t.rarity} size={16} />
                      {RARITY_META[t.rarity].label}
                    </span>
                  </td>
                  <td className="num px-3">{market.isLoading ? <span className="ghost inline-block h-3 w-16" /> : formatUsd(m?.priceUsd)}</td>
                  <td className={cn("num px-3", tr === "up" ? "text-up" : tr === "down" ? "text-down" : "text-fg-2")}>
                    {market.isLoading ? <span className="ghost inline-block h-3 w-12" /> : formatPct(m?.change24hPct)}
                  </td>
                  {withSparklines && (
                    <td className="px-3">
                      <Sparkline address={t.address} className="w-[96px]" />
                    </td>
                  )}
                  <td className="num px-3 text-right">
                    {formatQty(qty)}
                    <div className="t-caption">{m?.priceUsd != null ? `≈ ${formatUsd(m.priceUsd * qty)}` : "—"}</div>
                  </td>
                  <td className="num px-3 text-right">{(odds / 100).toFixed(2)}%</td>
                  <td className="px-3 text-right">
                    <div className="num">{left > 0 ? formatInt(left) : <span className="text-crimson">{!listed ? "Not listed" : "Not funded"}</span>}</div>
                    <div className="t-caption">capsules onchain</div>
                  </td>
                  <td className="px-3 text-right">
                    <a href={tokenMarket(t.address).url} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm" aria-label={`${t.symbol} market on ${tokenMarket(t.address).name}`}>
                      <ArrowUpRight size={14} />
                    </a>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* mobile list */}
      <ul className="mt-4 flex flex-col md:hidden">
        {shown.map(({ t, m, left, odds, qty }) => {
          const tr = trendOf(m?.change24hPct);
          return (
            <li key={t.address} id={`m-${t.symbol.toLowerCase()}`} className="flex items-center gap-3 border-b border-line py-3">
              <TokenAvatar src={tokenImage(t.address, m?.imageUrl)} symbol={t.symbol} size={36} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-[14.5px]">{t.symbol}</span>
                  <Capsule rarity={t.rarity} size={13} />
                  <span className="t-caption" style={{ color: t.rarity === "common" ? undefined : RARITY_META[t.rarity].tone }}>{RARITY_META[t.rarity].label}</span>
                </div>
                <div className="t-caption num">
                  {formatQty(qty)} / capsule · {(odds / 100).toFixed(2)}% · {left > 0 ? `${left} left` : "unavailable"}
                </div>
              </div>
              <div className="text-right">
                <div className="num text-[13.5px]">{formatUsd(m?.priceUsd)}</div>
                <div className={cn("num text-[12px]", tr === "up" ? "text-up" : tr === "down" ? "text-down" : "text-fg-2")}>{formatPct(m?.change24hPct, 1)}</div>
              </div>
            </li>
          );
        })}
      </ul>

      {shown.length === 0 && (
        <p className="py-12 text-center t-label">No rewards match that filter.</p>
      )}

      <StockDisclosure className="mt-4" />
      <p className="t-caption mt-4">
        Prices and 24h change from the Montra Markets public API (Melyon and tokenised stocks: Dexscreener), refreshed every 30s. &ldquo;Per capsule&rdquo; values are estimates at current prices, not guarantees.
        Inventory, amounts and chances are read live from the Lychee machine contract.
      </p>
    </div>
  );
}
