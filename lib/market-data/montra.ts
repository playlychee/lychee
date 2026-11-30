import "server-only";
import { cacheLife } from "next/cache";
import { z } from "zod";
import { REGISTRY } from "@/config/tokens";
import { fetchDexscreenerToken } from "./dexscreener";
import type { Candle, MarketOverview, MarketToken } from "./types";

/**
 * Montra Markets public API adapter (server-side only).
 * Docs: https://montramarkets.xyz/docs/api — read-only, no key, CORS open,
 * 5s edge cache, 429 + retry-after when rate-limited.
 *
 * We cache for 20s server-side so visitors never fan out to Montra directly.
 * Nothing here is ever fabricated: on failure the caller gets `unavailable`.
 * Registry tokens that aren't Montra launches (`market` set) use Dexscreener (./dexscreener.ts).
 */

export const MONTRA_API = process.env.MARKET_DATA_API_URL ?? "https://api.montramarkets.xyz";

const num = z.union([z.number(), z.string()]).nullable().optional().transform((v) => (v == null ? null : Number(v)));

const TokenSchema = z.object({
  address: z.string().regex(/^0x[0-9a-fA-F]{40}$/),
  name: z.string(),
  symbol: z.string(),
  imageUrl: z.string().nullable().optional(),
  priceUsd: num,
  marketCapUsd: num,
  volume24hUsd: num,
  change24hPct: num,
  holders: num,
  lastTradeAt: num,
  quote: z.object({ symbol: z.string(), usd: num }).partial().nullable().optional(),
  graduation: z.object({ stage: z.string().nullable().optional() }).partial().nullable().optional(),
});

const TokensResponse = z.object({ tokens: z.array(TokenSchema), total: z.number().optional() });

const ConfigResponse = z.object({
  chainId: z.number(),
  quotes: z.array(z.object({ symbol: z.string(), usd: num, usdSource: z.string().optional(), usdAt: num })),
});

const CandlesResponse = z.object({
  interval: z.string(),
  candles: z.array(z.object({ t: z.number(), close: z.union([z.string(), z.number()]), quoteUsd: num })),
});

async function getJson(path: string) {
  const res = await fetch(`${MONTRA_API}${path}`, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) throw new Error(`Montra API ${res.status} for ${path}`);
  return res.json();
}

function safeImage(url: string | null | undefined) {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

export async function fetchOverview(): Promise<MarketOverview> {
  "use cache";
  cacheLife({ stale: 15, revalidate: 20, expire: 300 });

  const [cfgRaw, listRaw] = await Promise.all([
    getJson("/api/config"),
    getJson("/api/tokens?sort=mcap&limit=100&page=1"),
  ]);
  const cfg = ConfigResponse.parse(cfgRaw);
  const list = TokensResponse.parse(listRaw);
  const hype = cfg.quotes.find((q) => q.symbol === "HYPE");
  const byAddr = new Map(list.tokens.map((t) => [t.address.toLowerCase(), t]));

  const toMarket = (t: z.infer<typeof TokenSchema>): MarketToken => ({
    address: t.address.toLowerCase(),
    name: t.name,
    symbol: t.symbol,
    imageUrl: safeImage(t.imageUrl),
    priceUsd: t.priceUsd,
    marketCapUsd: t.marketCapUsd,
    volume24hUsd: t.volume24hUsd,
    change24hPct: t.change24hPct,
    holders: t.holders,
    lastTradeAt: t.lastTradeAt,
    stage: t.graduation?.stage ?? null,
  });

  // Registry tokens that fell out of the top 100 are fetched individually. Tokens that aren't
  // Montra launches come from their own pair on Dexscreener instead.
  const missing = REGISTRY.filter((r) => !r.market && !byAddr.has(r.address.toLowerCase()));
  const [extra, external] = await Promise.all([
    Promise.all(
      missing.map(async (r) => {
        try {
          return TokenSchema.parse(await getJson(`/api/tokens/${r.address}`));
        } catch {
          return null;
        }
      }),
    ),
    Promise.all(REGISTRY.filter((r) => r.market).map(fetchDexscreenerToken)),
  ]);
  for (const e of extra) if (e) byAddr.set(e.address.toLowerCase(), e);
  const externalByAddr = new Map(external.filter((x): x is MarketToken => !!x).map((x) => [x.address, x]));

  return {
    source: "montra",
    chainId: cfg.chainId,
    fetchedAt: Date.now(),
    hypeUsd: hype?.usd ?? null,
    hypeUsdAt: hype?.usdAt ?? null,
    registry: REGISTRY.map((r) => {
      const ext = externalByAddr.get(r.address.toLowerCase());
      if (ext) return ext;
      const m = byAddr.get(r.address.toLowerCase());
      return m ? toMarket(m) : null;
    }).filter((x): x is MarketToken => !!x),
    discovered: list.tokens.slice(0, 40).map(toMarket),
    discoveredTotal: list.total ?? null,
  };
}

export async function fetchCandles(address: string): Promise<Candle[]> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 });
  const raw = CandlesResponse.parse(await getJson(`/api/tokens/${address}/candles?interval=1h&limit=48`));
  return raw.candles
    .map((c) => ({ t: c.t, close: Number(c.close) * (c.quoteUsd ?? 0) }))
    .filter((c) => Number.isFinite(c.close) && c.close > 0);
}
