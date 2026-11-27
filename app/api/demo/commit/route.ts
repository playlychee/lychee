import { z } from "zod";
import { demoCommitment, usingFallbackSecret } from "@/lib/fairness/demo-beacon";
import { clientKey, rateLimit, tooMany } from "@/lib/rate-limit";

const Q = z.object({
  session: z.string().regex(/^[0-9a-f]{32}$/),
  nonce: z.coerce.number().int().min(0).max(1_000_000),
});

/** Returns SHA-256(serverSeed) for (session, nonce) — published before the pull. */
export async function GET(req: Request) {
  const rl = rateLimit(`commit:${clientKey(req)}`, { capacity: 40, refillPerSec: 2 });
  if (!rl.ok) return tooMany(rl.retryAfter);
  const url = new URL(req.url);
  const parsed = Q.safeParse({ session: url.searchParams.get("session"), nonce: url.searchParams.get("nonce") });
  if (!parsed.success) return Response.json({ error: "invalid request" }, { status: 400 });
  const { session, nonce } = parsed.data;
  return Response.json(
    { session, nonce, commitment: await demoCommitment(session, nonce), demo: true, fallbackSecret: usingFallbackSecret() },
    { headers: { "cache-control": "no-store" } },
  );
}
