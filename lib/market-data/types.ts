export interface MarketToken {
  address: string; // lowercase
  name: string;
  symbol: string;
  imageUrl: string | null;
  priceUsd: number | null;
  marketCapUsd: number | null;
  volume24hUsd: number | null;
  change24hPct: number | null;
  holders: number | null;
  lastTradeAt: number | null;
  stage: string | null;
}

export interface MarketOverview {
  source: "montra";
  chainId: number;
  fetchedAt: number;
  hypeUsd: number | null;
  hypeUsdAt: number | null;
  /** Market data for Lychee's approved registry tokens. */
  registry: MarketToken[];
  /** Top ecosystem tokens by market cap — discovered, not approved. */
  discovered: MarketToken[];
  discoveredTotal: number | null;
}

export type MarketResult =
  | { status: "ok"; data: MarketOverview }
  | { status: "unavailable"; reason: string; at: number };

export interface Candle {
  t: number;
  close: number; // USD
}
