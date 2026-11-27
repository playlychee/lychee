import { isAddress } from "viem";
import { readActivity } from "@/lib/blockchain/protocol";
import { clientKey, rateLimit, tooMany } from "@/lib/rate-limit";

export async function GET(req: Request) {
  const rl = rateLimit(`activity:${clientKey(req)}`, { capacity: 30, refillPerSec: 1 });
  if (!rl.ok) return tooMany(rl.retryAfter);
  const player = new URL(req.url).searchParams.get("player");
  if (player && !isAddress(player)) return Response.json({ error: "invalid address" }, { status: 400 });
  return Response.json(await readActivity({ player: (player as `0x${string}`) ?? undefined }), {
    headers: { "cache-control": "public, s-maxage=10, stale-while-revalidate=30" },
  });
}
