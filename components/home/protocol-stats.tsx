"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useMounted } from "@/hooks/use-mounted";
import { useDemoState } from "@/hooks/use-demo-machine";
import type { ProtocolStats as Stats } from "@/lib/blockchain/protocol";
import { formatInt } from "@/lib/utils";

export function ProtocolStats() {
  const mounted = useMounted();
  const demo = useDemoState();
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
        <span className="tag border-gold/40 text-gold">{live ? "Live · onchain" : "Pre-launch"}</span>
        {live
          ? <span>Confirmed onchain events only, as of block {formatInt(live.block)}.</span>
          : s?.status === "unavailable"
            ? <span>Onchain statistics are temporarily unavailable ({s.reason}).</span>
            : <span>Counts confirmed onchain pulls only. No Lychee contract is live yet, so every count is zero.</span>}
        {mounted && demo && demo.pulls.length > 0 && (
          <Link href="/portfolio" className="link">
            Your {demo.pulls.length} demo pull{demo.pulls.length === 1 ? "" : "s"} are kept separately.
          </Link>
        )}
      </p>
    </div>
  );
}
