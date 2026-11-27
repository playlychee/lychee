"use client";

import { useQuery } from "@tanstack/react-query";
import * as Tooltip from "@radix-ui/react-tooltip";
import { ACTIVE_NETWORK } from "@/config/network";
import { cn, formatInt } from "@/lib/utils";

export interface NetworkHealth {
  status: "ok" | "mismatch" | "down";
  chainId?: number;
  expectedChainId: number;
  blockNumber?: number;
  latencyMs?: number;
  error?: string;
}

export function useNetworkHealth() {
  return useQuery<NetworkHealth>({
    queryKey: ["network-health"],
    queryFn: async () => {
      const r = await fetch("/api/network");
      return r.json();
    },
    refetchInterval: 30_000,
  });
}

export function NetworkStatus({ className }: { className?: string }) {
  const { data, isLoading } = useNetworkHealth();
  const tone = isLoading ? "bg-fg-2" : data?.status === "ok" ? "bg-up" : "bg-crimson";
  const label = isLoading ? "Checking" : data?.status === "ok" ? ACTIVE_NETWORK.name : data?.status === "mismatch" ? "Chain mismatch" : "RPC down";
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <span className={cn("inline-flex h-[34px] items-center gap-2 border border-line px-2.5 text-[12.5px] text-fg-1", className)} style={{ borderRadius: 2 }} tabIndex={0} aria-label={`Network status: ${label}`}>
          <span className={cn("relative h-1.5 w-1.5 rounded-full", tone)} aria-hidden>
            {data?.status === "ok" && <span className="absolute inset-0 animate-ping rounded-full bg-up opacity-40" />}
          </span>
          {label}
        </span>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content sideOffset={6} className="z-50 border border-line-2 bg-bg-1 px-3 py-2 text-[12px] text-fg-1 shadow-xl" style={{ borderRadius: 2 }}>
          <div className="num">
            chain {data?.chainId ?? "—"} · expected {ACTIVE_NETWORK.chainId}
          </div>
          {data?.blockNumber != null && <div className="num">block {formatInt(data.blockNumber)} · {data.latencyMs}ms</div>}
          {data?.error && <div className="text-crimson">{data.error}</div>}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
