"use client";

import { useQuery } from "@tanstack/react-query";
import { useMounted } from "@/hooks/use-mounted";
import type { ProtocolStats as Stats } from "@/lib/blockchain/protocol";
import { formatInt } from "@/lib/utils";

export function ProtocolStats() {
  const mounted = useMounted();
  const q = useQuery<Stats>({ queryKey: ["protocol"], queryFn: () => fetch("/api/protocol").then((r) => r.json()), refetchInterval: 30_000 });
  const s = mounted ? q.data : undefined;
  const live = s?.status === "ok" ? s : null;

  const items = [
    { label: "Total pulls", value: live?.totalPulls },
    { label: "Rewards distributed", value: live?.rewardsDistributed },
    { label: "Unique wallets", value: live?.uniqueWallets },
    { label: "Active reward tokens", value: live?.activeRewardTokens },
  ];

  return (
    <div>
      <div className="grid grid-cols-2 border-y border-line sm:grid-cols-4">
        {items.map((it, i) => (
          <div key={it.label} className={`py-6 pr-4 sm:py-8 ${i > 0 ? "sm:border-l sm:border-line sm:pl-6" : ""} ${i % 2 === 1 ? "border-l border-line pl-4 sm:pl-6" : ""} ${i > 1 ? "border-t border-line sm:border-t-0" : ""}`}>
            <div className="t-label">{it.label}</div>
            <div className="t-figure mt-3" aria-live="polite">
              {!s ? <span className="ghost inline-block h-9 w-16 align-middle" /> : formatInt(it.value ?? 0)}
            </div>
          </div>
        ))}
      </div>
      <p className="t-caption mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="tag border-up/40 text-up">{live ? "Live · onchain" : "Reading onchain"}</span>
        {live
          ? <span>Confirmed onchain events only, as of block {formatInt(live.block)}.</span>
          : s?.status === "unavailable"
            ? <span>Onchain statistics are temporarily unavailable ({s.reason}).</span>
            : <span>Counts confirmed onchain pulls only.</span>}
      </p>
    </div>
  );
}
