import { encodeAbiParameters, encodePacked, keccak256, type Hex } from "viem";

/**
 * Lychee's outcome math, mirrored from the contracts so anyone can recompute a pull:
 *   HashChainRandomness.reveal   rand   = keccak256(abi.encode(seed, userSeed, pullId))
 *                                link   = keccak256(abi.encodePacked(seed)) == previous seed (or committed head)
 *   LycheeMachine._rarityFor     roll   = uint(keccak256(abi.encode(rand, pullId, "rarity"))) % 10000
 *   LycheeMachine._selectReward  pick   = uint(keccak256(abi.encode(rand, pullId, "token"))) % available
 * Rarity codes match the contract: 0 common, 1 rare, 2 legendary.
 */
export const BPS = 10_000n;
export const RARITY_CODE = { common: 0, rare: 1, legendary: 2 } as const;
export const RARITY_NAME = ["common", "rare", "legendary"] as const;

export function randomnessFor(seed: Hex, userSeed: Hex, pullId: bigint): Hex {
  return keccak256(encodeAbiParameters([{ type: "bytes32" }, { type: "bytes32" }, { type: "uint256" }], [seed, userSeed, pullId]));
}

export function chainLink(seed: Hex): Hex {
  return keccak256(encodePacked(["bytes32"], [seed]));
}

function tagged(rand: Hex, pullId: bigint, tag: string): bigint {
  return BigInt(keccak256(encodeAbiParameters([{ type: "bytes32" }, { type: "uint256" }, { type: "string" }], [rand, pullId, tag])));
}

export function rarityRoll(rand: Hex, pullId: bigint): number {
  return Number(tagged(rand, pullId, "rarity") % BPS);
}

export function rarityFor(roll: number, legendaryBps: number, rareBps: number): 0 | 1 | 2 {
  if (roll < legendaryBps) return 2;
  if (roll < legendaryBps + rareBps) return 1;
  return 0;
}

/** Index into the tier's rewards that still had capsules at settlement. */
export function tokenPick(rand: Hex, pullId: bigint, available: number): number {
  if (available <= 0) throw new Error("no available rewards");
  return Number(tagged(rand, pullId, "token") % BigInt(available));
}

export interface RewardState {
  rarity: number;
  active: boolean;
  capsules: number;
}

/** Replays _selectReward over a rewards snapshot; returns the reward id, or null if the tier was empty. */
export function selectReward(rewards: RewardState[], rarity: number, rand: Hex, pullId: bigint): number | null {
  const ids = rewards.map((r, id) => ({ ...r, id })).filter((r) => r.rarity === rarity && r.active && r.capsules > 0);
  if (!ids.length) return null;
  return ids[tokenPick(rand, pullId, ids.length)].id;
}
