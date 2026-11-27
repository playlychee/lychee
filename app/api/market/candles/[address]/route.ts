import { registryToken } from "@/config/tokens";
import { fetchCandles } from "@/lib/market-data/montra";
import { clientKey, rateLimit, tooMany } from "@/lib/rate-limit";

export async function GET(req: Request, ctx: RouteContext<"/api/market/candles/[address]">) {
  const { address } = await ctx.params;
  // Only proxy candles for approved registry tokens — this is not an open proxy.
  if (!/^0x[0-9a-fA-F]{40}$/.test(address) || !registryToken(address)) {
    return Response.json({ error: "unknown token" }, { status: 404 });
  }
  const rl = rateLimit(`candles:${clientKey(req)}`, { capacity: 60, refillPerSec: 2 });
  if (!rl.ok) return tooMany(rl.retryAfter);
  try {
    const candles = await fetchCandles(address.toLowerCase());
    return Response.json({ status: "ok", candles }, { headers: { "cache-control": "public, s-maxage=120, stale-while-revalidate=600" } });
  } catch {
    return Response.json({ status: "unavailable", candles: [] });
  }
}
