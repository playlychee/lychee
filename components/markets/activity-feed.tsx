"use client";

import type React from "react";

import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight } from "lucide-react";
import { formatUnits } from "viem";
import { RARITIES, RARITY_META } from "@/config/machine";
import { ACTIVE_NETWORK, explorerTx } from "@/config/network";
import { registryToken } from "@/config/tokens";
import { useMounted } from "@/hooks/use-mounted";
import type { ActivityResult } from "@/lib/blockchain/protocol";
import { formatInt, formatNumber, shortAddress, timeAgo } from "@/lib/utils";
import { useNetworkHealth } from "@/components/wallet/network-status";
import { LycheeBranch } from "@/components/lychee/botanical";

export function useActivity(player?: string) {
  const mounted = useMounted();
  const q = useQuery<ActivityResult>({
    queryKey: ["activity", player ?? "all"],
    queryFn: () => fetch(`/api/activity${player ? `?player=${player}` : ""}`).then((r) => r.json()),
    refetchInterval: 15_000,
  });
  return mounted ? q : { ...q, data: undefined, isLoading: true };
}

export function ActivityTable({ player, limit = 12, emptyTitle }: { player?: string; limit?: number; emptyTitle?: React.ReactNode }) {
  const { data, isLoading } = useActivity(player);
  if (isLoading || !data) {
    return (
      <div className="flex flex-col gap-2 py-4" aria-busy>
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="ghost h-10 w-full" />
        ))}
      </div>
    );
  }
  if (data.status !== "ok" || data.events.length === 0) {
    return (
      <div className="relative overflow-hidden border border-line px-6 py-12 text-center sm:py-16" style={{ borderRadius: 2 }}>
        <LycheeBranch className="pointer-events-none absolute -right-10 -top-6 w-[340px] opacity-60" opacity={0.25} />
        <p className="font-serif text-[26px] leading-tight">{emptyTitle ?? <>The garden is <em>quiet.</em></>}</p>
        <p className="t-label mx-auto mt-3 max-w-[460px]">
          {data.status === "pre-launch"
            ? `No confirmed pulls exist yet — ${data.reason} Demo pulls are never shown here.`
            : data.status === "unavailable"
              ? `Onchain activity could not be read right now (${data.reason}). Nothing is shown rather than something invented.`
              : "No confirmed pulls in the indexed range yet."}
        </p>
      </div>
    );
  }
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[720px] text-[13.5px]">
        <thead>
          <tr className="border-b border-line text-left">
            {["Wallet", "Reward", "Amount", "Rarity", "Status", "Time", ""].map((h) => (
              <th key={h} scope="col" className="h-10 px-3 font-normal t-caption">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.events.slice(0, limit).map((e) => {
            const t = registryToken(e.token);
            const rar = RARITIES[e.rarity] ?? "common";
            const url = explorerTx(e.txHash);
            return (
              <tr key={e.txHash + e.pullId} className="h-12 border-b border-line/60">
                <td className="num px-3">{shortAddress(e.player)}</td>
                <td className="px-3">{t?.symbol ?? shortAddress(e.token)}</td>
                <td className="num px-3">{formatNumber(Number(formatUnits(BigInt(e.amount), t?.decimals ?? 18)), 2)}</td>
                <td className="px-3" style={{ color: rar === "common" ? "var(--fg-1)" : RARITY_META[rar].tone }}>{RARITY_META[rar].label}</td>
                <td className="px-3 text-up">Settled</td>
                <td className="px-3 text-fg-2">{e.timestamp ? timeAgo(e.timestamp) : `#${formatInt(e.blockNumber)}`}</td>
                <td className="px-3 text-right">
                  {url && (
                    <a href={url} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm" aria-label="View transaction">
                      <ArrowUpRight size={14} />
                    </a>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Compact live panel: real network pulse plus indexer state. */
export function LivePanel() {
  const net = useNetworkHealth();
  const act = useActivity();
  const mounted = useMounted();
  const d = mounted ? net.data : undefined;
  return (
    <div className="card flex h-full flex-col p-5">
      <div className="flex items-center justify-between">
        <div className="panel-title">Live</div>
        <span className="flex items-center gap-1.5 text-[11px] text-fg-2">
          <span className={`h-1.5 w-1.5 rounded-full ${d?.status === "ok" ? "bg-up" : "bg-fg-3"}`} aria-hidden />
          {d?.status === "ok" ? "streaming" : "connecting"}
        </span>
      </div>
      <dl className="mt-4 flex flex-col gap-3 text-[13px]">
        <div className="flex justify-between gap-3">
          <dt className="text-fg-1">Network</dt>
          <dd>{ACTIVE_NETWORK.name}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-fg-1">Chain ID (RPC-verified)</dt>
          <dd className="num">{d?.chainId ?? "…"}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-fg-1">Latest block</dt>
          <dd className="num">{d?.blockNumber != null ? formatInt(d.blockNumber) : "…"}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-fg-1">RPC latency</dt>
          <dd className="num">{d?.latencyMs != null ? `${d.latencyMs} ms` : "…"}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-fg-1">Indexer</dt>
          <dd className="text-right">{act.data?.status === "ok" ? `blocks ${formatInt(act.data.fromBlock)}–${formatInt(act.data.toBlock)}` : act.data?.status === "pre-launch" ? "Waiting for deployment" : "…"}</dd>
        </div>
      </dl>
      <p className="t-caption mt-auto pt-5">Activity comes from indexed <span className="num">PullSettled</span> events on the Lychee machine contract — never from the demo.</p>
    </div>
  );
}
