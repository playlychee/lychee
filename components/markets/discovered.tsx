"use client";

import { ArrowUpRight } from "lucide-react";
import { EXTERNAL } from "@/config/site";
import { REGISTRY, REGISTRY_BY_ADDRESS } from "@/config/tokens";
import { useMarket } from "@/hooks/use-market";
import { useInventoryView } from "@/hooks/use-inventory";
import { cn, formatCompact, formatInt, formatPct, formatUsd, trendOf } from "@/lib/utils";
import { TokenAvatar } from "./token-avatar";

export function PoolSets() {
  const q = useMarket();
  const view = useInventoryView();
  const live = view.source === "onchain";
  const total = q.data?.status === "ok" ? q.data.data.discoveredTotal : null;
  const sets = [
    { k: "Discovered", v: total != null ? formatInt(total) : "…", d: "Tokens launched on Elysium via Montra, per its public API. Discovery is not approval." },
    { k: "Approved", v: String(REGISTRY.length), d: "Verified by contract address, symbol and decimals onchain. Eligible for the demo machine." },
    live
      ? { k: "Funded", v: view.loading ? "…" : String(view.fundedCount), d: "Deposited in the deployed Lychee machine and drawable right now. Read live from the contract." }
      : { k: "Funded", v: "0", d: "Deposited in a deployed Lychee contract. None yet — paid pulls are disabled." },
  ];
  return (
    <div className="grid gap-px overflow-hidden border border-line bg-line sm:grid-cols-3" style={{ borderRadius: 2 }}>
      {sets.map((s, i) => (
        <div key={s.k} className="bg-bg-1 p-6">
          <div className="flex items-baseline justify-between">
            <span className="t-label">{s.k}</span>
            <span className="num text-[11px] text-fg-3">0{i + 1}</span>
          </div>
          <div className="t-figure mt-3">{s.v}</div>
          <p className="t-caption mt-3 max-w-[300px]">{s.d}</p>
        </div>
      ))}
    </div>
  );
}

export function DiscoveredList() {
  const q = useMarket();
  if (q.isLoading) return <div className="ghost h-40 w-full" />;
  if (q.data?.status !== "ok") return <p className="t-label">Ecosystem data is unavailable right now.</p>;
  const rows = q.data.data.discovered.filter((t) => !REGISTRY_BY_ADDRESS.has(t.address)).slice(0, 18);
  return (
    <div className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
      {rows.map((t) => {
        const tr = trendOf(t.change24hPct);
        return (
          <a
            key={t.address}
            href={EXTERNAL.montraToken(t.address)}
            target="_blank"
            rel="noreferrer"
            className="group flex items-center gap-3 border-b border-line py-3 transition-colors hover:bg-bg-1"
          >
            <TokenAvatar src={t.imageUrl} symbol={t.symbol} size={28} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13.5px]">{t.symbol}</div>
              <div className="t-caption">mcap {t.marketCapUsd != null ? `$${formatCompact(t.marketCapUsd)}` : "—"}</div>
            </div>
            <div className="text-right">
              <div className="num text-[12.5px]">{formatUsd(t.priceUsd)}</div>
              <div className={cn("num text-[11.5px]", tr === "up" ? "text-up" : tr === "down" ? "text-down" : "text-fg-2")}>{formatPct(t.change24hPct, 1)}</div>
            </div>
            <ArrowUpRight size={13} className="text-fg-3 group-hover:text-fg" aria-hidden />
          </a>
        );
      })}
    </div>
  );
}
