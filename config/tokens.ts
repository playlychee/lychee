/**
 * Lychee token registry.
 *
 * Three distinct sets — never conflate them in the UI:
 *   1. DISCOVERED  — any token returned by the ecosystem market data provider.
 *   2. APPROVED    — the list below: verified by contract address, eligible to be
 *                    placed in a machine. Approval here is for the DEMO machine only.
 *   3. FUNDED      — approved tokens actually deposited in a deployed Lychee
 *                    machine contract. Read onchain only. Currently: none.
 *
 * Verification (2026-11-27, Elysium mainnet 99901, rpc.elysium.kinetiq.xyz):
 *   symbol() and decimals() read onchain with `cast call`; address matches the
 *   Montra API (`/api/tokens?sort=mcap`). Transfer behaviour (fee-on-transfer,
 *   blocklists, rebasing) has NOT been tested — required before funding.
 *   See TOKEN_REGISTRY.md.
 */

import type { Rarity } from "./machine";

export interface RegistryToken {
  address: `0x${string}`;
  symbol: string;
  name: string;
  decimals: number;
  /** Quote asset of its Montra pool, informational. */
  quote: "HYPE" | "KNTQ";
  rarity: Rarity;
  /** Tokens awarded per capsule in the demo machine. Not a promise of value. */
  demoQuantity: number;
  /** Capsules allocated to this token in a fresh demo session. */
  demoCapsules: number;
  verified: {
    onchainSymbol: true;
    onchainDecimals: true;
    transferBehaviour: false;
  };
}

const v = { onchainSymbol: true, onchainDecimals: true, transferBehaviour: false } as const;

export const REGISTRY: RegistryToken[] = [
  // Legendary
  { address: "0x063f7cc5339f92a5fd7baf3d22233044fda1f327", symbol: "MONTRA", name: "Montra", decimals: 18, quote: "KNTQ", rarity: "legendary", demoQuantity: 600, demoCapsules: 12, verified: v },
  { address: "0xd12609ddb1cd18280c7c14fb2cb5091cfea37f2d", symbol: "LiquidV", name: "LiquidV", decimals: 18, quote: "HYPE", rarity: "legendary", demoQuantity: 2_500, demoCapsules: 12, verified: v },
  // Rare
  { address: "0x547a2a9c5af6e4372ead794e80eaf3f42dbbaaac", symbol: "BLOB", name: "Blob", decimals: 18, quote: "KNTQ", rarity: "rare", demoQuantity: 2_000, demoCapsules: 40, verified: v },
  { address: "0x32193afd14c53f12c45a4c04eca9f7ba98e3ec71", symbol: "EACCAT", name: "eaccat", decimals: 18, quote: "HYPE", rarity: "rare", demoQuantity: 3_000, demoCapsules: 40, verified: v },
  { address: "0xe9c952cd198ff412113a465d34ff2c233f6f4ca1", symbol: "NUM", name: "Numpay", decimals: 18, quote: "HYPE", rarity: "rare", demoQuantity: 3_500, demoCapsules: 40, verified: v },
  { address: "0xd662d66ec991a3eae4ecbda34327264c53d4cf38", symbol: "CHAMELEON", name: "CHAMELEON", decimals: 18, quote: "HYPE", rarity: "rare", demoQuantity: 4_000, demoCapsules: 40, verified: v },
  // Common
  { address: "0xc6333959d096f151dee397ac56c9259a1127b870", symbol: "TAIL", name: "TAIL", decimals: 18, quote: "HYPE", rarity: "common", demoQuantity: 1_500, demoCapsules: 60, verified: v },
  { address: "0xc6673922b09570711675873f9dbd3b389117163b", symbol: "JELLY", name: "Jellysium", decimals: 18, quote: "HYPE", rarity: "common", demoQuantity: 1_800, demoCapsules: 60, verified: v },
  { address: "0x892723bf41f2e1af70adb1ff19036810888473a3", symbol: "PANTHEON", name: "Pantheon", decimals: 18, quote: "HYPE", rarity: "common", demoQuantity: 2_500, demoCapsules: 60, verified: v },
  { address: "0xe2b8bcb648a842127efe2a5a773b2628c11f0a2b", symbol: "TOKOS", name: "Tokos Rates", decimals: 18, quote: "HYPE", rarity: "common", demoQuantity: 2_500, demoCapsules: 60, verified: v },
  { address: "0x74f811f35134d73221e5491135e4c8f963316953", symbol: "AGI", name: "Agorian", decimals: 18, quote: "HYPE", rarity: "common", demoQuantity: 4_000, demoCapsules: 60, verified: v },
  { address: "0x0d442948a8748f0296af853c85ec054d875c010f", symbol: "LEASH", name: "Leash", decimals: 18, quote: "HYPE", rarity: "common", demoQuantity: 5_000, demoCapsules: 60, verified: v },
  { address: "0x7e7384e8c7e622e0bbf5813c399ffa4adb22dc44", symbol: "KORILA", name: "KORILA", decimals: 18, quote: "HYPE", rarity: "common", demoQuantity: 5_000, demoCapsules: 60, verified: v },
  { address: "0xfcd09d66de0092c2f9112458a55737bf4e5a98fd", symbol: "ETHEL", name: "ETHEL", decimals: 18, quote: "KNTQ", rarity: "common", demoQuantity: 8_000, demoCapsules: 60, verified: v },
];

export const REGISTRY_BY_ADDRESS = new Map(REGISTRY.map((t) => [t.address.toLowerCase(), t]));

export function registryToken(address: string) {
  return REGISTRY_BY_ADDRESS.get(address.toLowerCase());
}
