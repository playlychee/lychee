/**
 * Lychee token registry.
 *
 * Three distinct sets — never conflate them in the UI:
 *   1. DISCOVERED  — any token returned by the ecosystem market data provider.
 *   2. APPROVED    — the list below: Montra's top 15 plus owner additions, verified by
 *                    contract address.
 *   3. FUNDED      — approved tokens actually deposited in the deployed Lychee
 *                    machine contract. Read onchain only.
 *
 * Verification (2026-11-27, Elysium mainnet 99901, rpc.elysium.kinetiq.xyz):
 *   symbol() and decimals() read onchain with `cast call`; address matches the
 *   Montra API (`/api/tokens?sort=mcap`). Transfer behaviour (fee-on-transfer,
 *   blocklists, rebasing) has NOT been tested — required before funding.
 *   See TOKEN_REGISTRY.md.
 */

import type { Rarity } from "./machine";
import { EXTERNAL } from "./site";

export interface RegistryToken {
  address: `0x${string}`;
  symbol: string;
  name: string;
  decimals: number;
  /** Quote asset of its Montra pool, informational. */
  quote: "HYPE" | "KNTQ";
  rarity: Rarity;
  /** Tokens per capsule — the onchain listing amount (rewards.json). Sized for a 0.01 HYPE pull. Not a promise of value. */
  quantity: number;
  verified: {
    onchainSymbol: true;
    onchainDecimals: true;
    transferBehaviour: false;
  };
  /** Its market, when it isn't a Montra launch (Montra's API and token pages don't know it). */
  market?: { name: "Dexscreener"; url: string };
}

const v = { onchainSymbol: true, onchainDecimals: true, transferBehaviour: false } as const;

// SNAPSHOT: Montra top 15 by market cap, snapshot 2026-11-28
export const TOP15: RegistryToken[] = [
  // Legendary
  { address: "0x063f7cc5339f92a5fd7baf3d22233044fda1f327", symbol: "MONTRA", name: "Montra", decimals: 18, quote: "KNTQ", rarity: "legendary", quantity: 200, verified: v },
  { address: "0xd12609ddb1cd18280c7c14fb2cb5091cfea37f2d", symbol: "LiquidV", name: "LiquidV", decimals: 18, quote: "HYPE", rarity: "legendary", quantity: 1_000, verified: v },
  // Rare
  { address: "0x32193afd14c53f12c45a4c04eca9f7ba98e3ec71", symbol: "EACCAT", name: "eaccat", decimals: 18, quote: "HYPE", rarity: "rare", quantity: 690, verified: v },
  { address: "0x547a2a9c5af6e4372ead794e80eaf3f42dbbaaac", symbol: "BLOB", name: "Blob", decimals: 18, quote: "KNTQ", rarity: "rare", quantity: 750, verified: v },
  { address: "0xe2b8bcb648a842127efe2a5a773b2628c11f0a2b", symbol: "TOKOS", name: "Tokos Rates", decimals: 18, quote: "HYPE", rarity: "rare", quantity: 1_200, verified: v },
  { address: "0xe9c952cd198ff412113a465d34ff2c233f6f4ca1", symbol: "NUM", name: "Numpay", decimals: 18, quote: "HYPE", rarity: "rare", quantity: 1_200, verified: v },
  // Common
  { address: "0xd662d66ec991a3eae4ecbda34327264c53d4cf38", symbol: "CHAMELEON", name: "CHAMELEON", decimals: 18, quote: "HYPE", rarity: "common", quantity: 540, verified: v },
  { address: "0xc6333959d096f151dee397ac56c9259a1127b870", symbol: "TAIL", name: "TAIL", decimals: 18, quote: "HYPE", rarity: "common", quantity: 680, verified: v },
  { address: "0x6d1523348ad84210ee51d08676618ff5dd2b2819", symbol: "UNSEEN", name: "unseen", decimals: 18, quote: "HYPE", rarity: "common", quantity: 790, verified: v },
  { address: "0x5ebd8efb0ff0387702365ec0baccda20621f54eb", symbol: "YTR", name: "Yutori", decimals: 18, quote: "HYPE", rarity: "common", quantity: 800, verified: v },
  { address: "0x892723bf41f2e1af70adb1ff19036810888473a3", symbol: "PANTHEON", name: "Pantheon", decimals: 18, quote: "HYPE", rarity: "common", quantity: 890, verified: v },
  { address: "0xc6673922b09570711675873f9dbd3b389117163b", symbol: "JELLY", name: "Jellysium", decimals: 18, quote: "HYPE", rarity: "common", quantity: 930, verified: v },
  { address: "0x74f811f35134d73221e5491135e4c8f963316953", symbol: "AGI", name: "Agorian", decimals: 18, quote: "HYPE", rarity: "common", quantity: 1_100, verified: v },
  { address: "0x236feecd909ff562e775318c77781f4946c33b3b", symbol: "TESTICLES", name: "TESTICLES", decimals: 18, quote: "HYPE", rarity: "common", quantity: 1_400_000, verified: v },
  { address: "0x13d3fdfb6ff58c79bc8821ab9a7700b78a319373", symbol: "KLASH", name: "Klash", decimals: 18, quote: "HYPE", rarity: "common", quantity: 1_600, verified: v },
];

/**
 * Added by the owner outside the top-15 snapshot; `pnpm sync:top15 --write` leaves these alone.
 *
 * Melyon (added 2026-11-30): not a Montra launch. Address from its Dexscreener pair; symbol and
 * decimals read onchain. Its only pool is Uniswap v4 against KNTQ (pool id 0xbb1184dc…6ac97),
 * which the restock service buys through by explicit allowlist (services/restock/pools.mjs).
 */
export const ADDITIONS: RegistryToken[] = [
  { address: "0x2449631e56494cfd6b54486cfaeefb2e6473cf05", symbol: "Melyon", name: "Melyon", decimals: 18, quote: "KNTQ", rarity: "common", quantity: 1_800, verified: v, market: { name: "Dexscreener", url: "https://dexscreener.com/elysium/0xbb1184dc4ad6a043722b5614e31a594372ed93c858a72edd3110af635e56ac97" } },
];

export const REGISTRY: RegistryToken[] = [...TOP15, ...ADDITIONS];

export const REGISTRY_BY_ADDRESS = new Map(REGISTRY.map((t) => [t.address.toLowerCase(), t]));

export function registryToken(address: string) {
  return REGISTRY_BY_ADDRESS.get(address.toLowerCase());
}

/** Where to view or buy a reward token: its own market if it has one, otherwise Montra. */
export function tokenMarket(address: string) {
  const m = registryToken(address)?.market;
  return m ?? { name: "Montra" as const, url: EXTERNAL.montraToken(address) };
}
