import "server-only";
import { commitmentFor, hmacSha256, toHex } from "./rng";

/**
 * Stateless demo randomness beacon (server side).
 *
 *   serverSeed(session, n) = HMAC-SHA256(LYCHEE_DEMO_SECRET, `demo:${session}:${n}`)
 *
 * The browser fetches the commitment for its next nonce *before* pulling, then
 * receives the seed after submitting its client seed, and checks the seed
 * against the commitment. This mirrors the production commit → request →
 * reveal flow, but it is a DEMO: the operator could reveal seeds out of order,
 * and demo outcomes carry no value. Never use this for paid pulls.
 */

const FALLBACK = "lychee-demo-only-not-secret";

function secret() {
  return process.env.LYCHEE_DEMO_SECRET || FALLBACK;
}

export function usingFallbackSecret() {
  return !process.env.LYCHEE_DEMO_SECRET;
}

export async function demoSeed(session: string, nonce: number) {
  return toHex(await hmacSha256(secret(), `demo:${session}:${nonce}`));
}

export async function demoCommitment(session: string, nonce: number) {
  return commitmentFor(await demoSeed(session, nonce));
}
