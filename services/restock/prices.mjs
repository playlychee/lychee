/**
 * Reference prices for the restock service's sanity checks.
 *
 * Montra's API first (launch tokens, plus its quote assets — KNTQ and tokenised stocks — priced
 * from HyperCore); Dexscreener for anything Montra didn't answer (Montra's API refuses some
 * hosting providers, Railway included, and doesn't know tokens that aren't Montra launches).
 * A token with no reference price from either source is skipped by the restock service — it is
 * never bought blind.
 *
 * Dexscreener: the most liquid pair whose base token is the token, with at least
 * MIN_LIQUIDITY_USD. HYPE/USD: median of priceUsd / priceNative over HYPE- or WHYPE-quoted pairs.
 */
const DEX = "https://api.dexscreener.com";
const MIN_LIQUIDITY_USD = 5_000;
const timeout = () => AbortSignal.timeout(10_000);

async function json(url) {
  const r = await fetch(url, { headers: { accept: "application/json" }, signal: timeout() });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
}

async function fromMontra(api) {
  const out = { prices: new Map(), hypeUsd: null };
  try {
    const list = await json(`${api}/api/tokens?sort=mcap&limit=100`);
    for (const t of list.tokens) if (t.priceUsd > 0) out.prices.set(t.address.toLowerCase(), Number(t.priceUsd));
    const conf = await json(`${api}/api/config`);
    out.hypeUsd = conf.quotes.find((q) => q.symbol === "HYPE")?.usd ?? null;
    // Montra's quote assets (KNTQ, tokenised stocks) are priced from HyperCore spot markets.
    for (const q of conf.quotes) if (q.address && q.usd > 0 && !q.native) out.prices.set(q.address.toLowerCase(), Number(q.usd));
  } catch {}
  return out;
}

function median(xs) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

export async function fromDexscreener(addresses) {
  const out = { prices: new Map(), hypeUsd: null };
  const best = new Map();
  const hype = [];
  for (let i = 0; i < addresses.length; i += 30) {
    let pairs = [];
    try {
      pairs = await json(`${DEX}/tokens/v1/elysium/${addresses.slice(i, i + 30).join(",")}`);
    } catch {
      continue;
    }
    for (const p of pairs) {
      const liq = Number(p.liquidity?.usd ?? 0);
      const usd = Number(p.priceUsd);
      if (!(usd > 0) || liq < MIN_LIQUIDITY_USD || p.chainId !== "elysium") continue;
      const base = p.baseToken.address.toLowerCase();
      if (!best.has(base) || liq > best.get(base).liq) best.set(base, { liq, usd });
      if (["HYPE", "WHYPE"].includes(p.quoteToken.symbol) && Number(p.priceNative) > 0) hype.push(usd / Number(p.priceNative));
    }
  }
  for (const [a, v] of best) out.prices.set(a, v.usd);
  out.hypeUsd = median(hype);
  return out;
}

/** { prices: Map<lowercase address, usd>, hypeUsd, sources: { montra, dexscreener } } */
export async function referencePrices(api, addresses) {
  const want = addresses.map((a) => a.toLowerCase());
  const m = await fromMontra(api);
  const missing = want.filter((a) => !m.prices.has(a));
  const d = missing.length || !m.hypeUsd ? await fromDexscreener([...new Set([...missing, ...(m.hypeUsd ? [] : want)])]) : { prices: new Map(), hypeUsd: null };
  const prices = new Map(m.prices);
  for (const a of missing) if (d.prices.has(a)) prices.set(a, d.prices.get(a));
  return {
    prices,
    hypeUsd: m.hypeUsd ?? d.hypeUsd,
    sources: { montra: want.filter((a) => m.prices.has(a)).length, dexscreener: missing.filter((a) => d.prices.has(a)).length, none: want.filter((a) => !prices.has(a)).length },
  };
}
