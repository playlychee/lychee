import "server-only";
import { z } from "zod";
import type { RegistryToken } from "@/config/tokens";
import type { MarketToken } from "./types";

/**
 * Dexscreener public API (read-only, no key) — market data for registry tokens that aren't
 * Montra launches, so Montra's API doesn't know them. Docs: https://docs.dexscreener.com/api/reference
 *
 * Only the exact pair named in the registry entry is used, and its base token must be the
 * registry address. Anything else, or any failure, returns null: the UI then shows "unavailable".
 */
export const DEXSCREENER_API = "https://api.dexscreener.com";

const num = z.union([z.number(), z.string()]).nullable().optional().transform((v) => (v == null ? null : Number(v)));

const Pair = z.object({
  chainId: z.string(),
  pairAddress: z.string(),
  baseToken: z.object({ address: z.string(), name: z.string(), symbol: z.string() }),
  priceUsd: num,
  marketCap: num,
  volume: z.object({ h24: num }).partial().optional(),
  priceChange: z.object({ h24: num }).partial().optional(),
  info: z.object({ imageUrl: z.string().optional() }).partial().optional(),
});

function pairIdOf(url: string) {
  return url.split("/").pop()?.toLowerCase() ?? "";
}

function safeImage(url: string | undefined) {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

export async function fetchDexscreenerToken(t: RegistryToken): Promise<MarketToken | null> {
  if (t.market?.name !== "Dexscreener") return null;
  try {
    const res = await fetch(`${DEXSCREENER_API}/tokens/v1/elysium/${t.address}`, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return null;
    const pairs = z.array(Pair).parse(await res.json());
    const p = pairs.find((x) => x.chainId === "elysium" && x.pairAddress.toLowerCase() === pairIdOf(t.market!.url));
    if (!p || p.baseToken.address.toLowerCase() !== t.address.toLowerCase()) return null;
    return {
      address: t.address.toLowerCase(),
      name: t.name,
      symbol: t.symbol,
      imageUrl: safeImage(p.info?.imageUrl) ?? t.image ?? null,
      priceUsd: p.priceUsd,
      marketCapUsd: p.marketCap,
      volume24hUsd: p.volume?.h24 ?? null,
      change24hPct: p.priceChange?.h24 ?? null,
      holders: null,
      lastTradeAt: null,
      stage: null,
    };
  } catch {
    return null;
  }
}
