import { RARITIES, RARITY_META, type Rarity } from "@/config/machine";
import { REGISTRY, type RegistryToken } from "@/config/tokens";
import { deriveRolls, pickToken, rarityFromRoll, type Bands } from "@/lib/fairness/rng";

export type Inventory = Record<string, number>; // lowercase address -> capsules remaining

export const DEFAULT_BANDS: Bands = {
  legendary: RARITY_META.legendary.bps,
  rare: RARITY_META.rare.bps,
  common: RARITY_META.common.bps,
};

export function freshDemoInventory(): Inventory {
  return Object.fromEntries(REGISTRY.map((t) => [t.address.toLowerCase(), t.demoCapsules]));
}

export function availableIn(rarity: Rarity, inv: Inventory, registry: RegistryToken[] = REGISTRY) {
  return registry.filter((t) => t.rarity === rarity && (inv[t.address.toLowerCase()] ?? 0) > 0);
}

/**
 * A machine may only accept a pull when every published rarity tier still has
 * inventory. Otherwise the published odds would be false, so the machine closes
 * instead of silently re-weighting.
 */
export function machineAvailability(inv: Inventory, registry: RegistryToken[] = REGISTRY) {
  const empty = RARITIES.filter((r) => availableIn(r, inv, registry).length === 0);
  return { open: empty.length === 0, emptyTiers: empty };
}

export function tierCapsules(rarity: Rarity, inv: Inventory, registry: RegistryToken[] = REGISTRY) {
  return registry.filter((t) => t.rarity === rarity).reduce((s, t) => s + (inv[t.address.toLowerCase()] ?? 0), 0);
}

export interface Outcome {
  rarity: Rarity;
  token: RegistryToken;
  quantity: number;
  rarityRoll: number;
  tokenRoll: number;
  digest: string;
  candidates: string[]; // sorted addresses considered in the tier
}

export async function resolveOutcome(args: {
  serverSeed: string;
  clientSeed: string;
  nonce: number;
  inventory: Inventory;
  bands?: Bands;
  registry?: RegistryToken[];
}): Promise<Outcome> {
  const { serverSeed, clientSeed, nonce, inventory, bands = DEFAULT_BANDS, registry = REGISTRY } = args;
  const avail = machineAvailability(inventory, registry);
  if (!avail.open) throw new Error(`Machine closed: empty tier(s) ${avail.emptyTiers.join(", ")}`);
  const rolls = await deriveRolls(serverSeed, clientSeed, nonce);
  const rarity = rarityFromRoll(rolls.rarityRoll, bands);
  const candidates = availableIn(rarity, inventory, registry);
  const token = pickToken(candidates, rolls.tokenRoll)!;
  return {
    rarity,
    token,
    quantity: token.demoQuantity,
    rarityRoll: rolls.rarityRoll,
    tokenRoll: rolls.tokenRoll,
    digest: rolls.digest,
    candidates: candidates.map((c) => c.address.toLowerCase()).sort(),
  };
}

/** Probability of a specific token given current inventory (equal weight within tier). */
export function tokenProbabilityBps(token: RegistryToken, inv: Inventory, registry: RegistryToken[] = REGISTRY) {
  if ((inv[token.address.toLowerCase()] ?? 0) <= 0) return 0;
  const n = availableIn(token.rarity, inv, registry).length;
  return n ? RARITY_META[token.rarity].bps / n : 0;
}
