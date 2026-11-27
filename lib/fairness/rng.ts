/**
 * Lychee outcome derivation — shared by the demo, the verifier and the docs.
 *
 *   commitment = SHA-256(serverSeed)                       (published before the pull)
 *   digest     = HMAC-SHA256(key = serverSeed, msg = `${clientSeed}:${nonce}`)
 *   rarityRoll = uint32(digest[0..4])  mod 10_000          (basis points)
 *   tokenRoll  = uint32(digest[4..8])
 *
 * Rarity bands are laid out legendary → rare → common from zero, so a roll of
 * 0–499 is Legendary at 5%, 500–2999 Rare at 25%, 3000–9999 Common at 70%.
 * The token is chosen uniformly from the *available* tokens in that rarity,
 * sorted by lowercase address: index = tokenRoll mod n.
 *
 * Modulo bias of uint32 mod 10_000 is < 0.0003% and is disclosed on /fairness.
 *
 * Uses WebCrypto only, so the exact same code runs on the server, in the
 * browser, and in tests.
 */

import type { Rarity } from "@/config/machine";

const enc = new TextEncoder();

export function toHex(buf: ArrayBuffer | Uint8Array) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

export function fromHex(hex: string) {
  const h = hex.replace(/^0x/, "");
  if (h.length % 2 || /[^0-9a-f]/i.test(h)) throw new Error("invalid hex");
  const out = new Uint8Array(h.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function randomHex(bytes = 16) {
  const b = new Uint8Array(bytes);
  globalThis.crypto.getRandomValues(b);
  return toHex(b);
}

export async function sha256Hex(data: string | Uint8Array) {
  const bytes = typeof data === "string" ? enc.encode(data) : data;
  return toHex(await globalThis.crypto.subtle.digest("SHA-256", bytes as BufferSource));
}

export async function hmacSha256(key: Uint8Array | string, msg: string) {
  const k = typeof key === "string" ? enc.encode(key) : key;
  const ck = await globalThis.crypto.subtle.importKey("raw", k as BufferSource, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await globalThis.crypto.subtle.sign("HMAC", ck, enc.encode(msg)));
}

export async function commitmentFor(serverSeedHex: string) {
  return sha256Hex(fromHex(serverSeedHex));
}

export interface Rolls {
  digest: string;
  rarityRoll: number;
  tokenRoll: number;
}

export async function deriveRolls(serverSeedHex: string, clientSeed: string, nonce: number): Promise<Rolls> {
  const d = await hmacSha256(fromHex(serverSeedHex), `${clientSeed}:${nonce}`);
  const view = new DataView(d.buffer, d.byteOffset, d.byteLength);
  return {
    digest: toHex(d),
    rarityRoll: view.getUint32(0) % 10_000,
    tokenRoll: view.getUint32(4),
  };
}

export interface Bands {
  legendary: number;
  rare: number;
  common: number;
}

export function rarityFromRoll(roll: number, bands: Bands): Rarity {
  if (bands.legendary + bands.rare + bands.common !== 10_000) throw new Error("bands must sum to 10000 bps");
  if (roll < bands.legendary) return "legendary";
  if (roll < bands.legendary + bands.rare) return "rare";
  return "common";
}

export function pickToken<T extends { address: string }>(available: T[], tokenRoll: number): T | null {
  if (!available.length) return null;
  const sorted = [...available].sort((a, b) => (a.address.toLowerCase() < b.address.toLowerCase() ? -1 : 1));
  return sorted[tokenRoll % sorted.length];
}
