import "server-only";

/**
 * Minimal in-memory token bucket, keyed by client IP. Per server instance only —
 * good enough to stop a single client hammering the demo beacon or our market
 * proxy. Use a shared store (e.g. Upstash/Redis) behind a multi-instance deploy.
 */
const buckets = new Map<string, { tokens: number; at: number }>();

export function rateLimit(key: string, { capacity = 30, refillPerSec = 1 } = {}) {
  const now = Date.now();
  const b = buckets.get(key) ?? { tokens: capacity, at: now };
  b.tokens = Math.min(capacity, b.tokens + ((now - b.at) / 1000) * refillPerSec);
  b.at = now;
  const ok = b.tokens >= 1;
  if (ok) b.tokens -= 1;
  buckets.set(key, b);
  if (buckets.size > 10_000) buckets.clear();
  return { ok, retryAfter: ok ? 0 : Math.ceil((1 - b.tokens) / refillPerSec) };
}

export function clientKey(req: Request) {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
}

export function tooMany(retryAfter: number) {
  return Response.json({ error: "rate_limited" }, { status: 429, headers: { "retry-after": String(retryAfter) } });
}
