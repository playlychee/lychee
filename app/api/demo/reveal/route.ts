import { z } from "zod";
import { demoSeed } from "@/lib/fairness/demo-beacon";
import { clientKey, rateLimit, tooMany } from "@/lib/rate-limit";

const Body = z.object({
  session: z.string().regex(/^[0-9a-f]{32}$/),
  nonce: z.number().int().min(0).max(1_000_000),
  clientSeed: z.string().min(1).max(64).regex(/^[\x20-\x7e]+$/),
});

/**
 * Reveals the server seed for (session, nonce) once the client has submitted
 * its client seed. Outcome derivation happens in shared code (lib/machine/engine)
 * so the browser and the /fairness verifier compute the identical result.
 */
export async function POST(req: Request) {
  const rl = rateLimit(`reveal:${clientKey(req)}`, { capacity: 20, refillPerSec: 1 });
  if (!rl.ok) return tooMany(rl.retryAfter);
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return Response.json({ error: "invalid json" }, { status: 400 });
  }
  const parsed = Body.safeParse(json);
  if (!parsed.success) return Response.json({ error: "invalid request" }, { status: 400 });
  const { session, nonce, clientSeed } = parsed.data;
  return Response.json(
    { session, nonce, clientSeed, serverSeed: await demoSeed(session, nonce), demo: true },
    { headers: { "cache-control": "no-store" } },
  );
}
