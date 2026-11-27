"use client";

import { useQuery } from "@tanstack/react-query";
import { useMounted } from "./use-mounted";
import type { Candle, MarketResult, MarketToken } from "@/lib/market-data/types";

export function useMarket() {
  const mounted = useMounted();
  const q = useQuery<MarketResult>({
    queryKey: ["market"],
    queryFn: async () => {
      const r = await fetch("/api/market");
      if (!r.ok) return { status: "unavailable", reason: `HTTP ${r.status}`, at: Date.now() };
      return r.json();
    },
    refetchInterval: 30_000,
  });
  // Never render fetched data in the hydration pass.
  return mounted ? q : { ...q, data: undefined, isLoading: true, isError: false };
}

export function useMarketMap() {
  const q = useMarket();
  const map = new Map<string, MarketToken>();
  if (q.data?.status === "ok") for (const t of q.data.data.registry) map.set(t.address, t);
  return {
    ...q,
    map,
    hypeUsd: q.data?.status === "ok" ? q.data.data.hypeUsd : null,
    unavailable: q.data?.status === "unavailable" || q.isError,
  };
}

export function useCandles(address: string, enabled = true) {
  return useQuery<Candle[]>({
    queryKey: ["candles", address],
    enabled,
    staleTime: 120_000,
    queryFn: async () => {
      const r = await fetch(`/api/market/candles/${address}`);
      if (!r.ok) return [];
      const j = await r.json();
      return j.candles ?? [];
    },
  });
}
