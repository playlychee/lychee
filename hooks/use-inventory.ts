"use client";

import { formatUnits } from "viem";
import { RARITY_META, type Rarity } from "@/config/machine";
import { REGISTRY } from "@/config/tokens";
import { useOnchainMachine } from "./use-onchain-machine";

export interface TokenInventory {
  rarity: Rarity;
  /** Capsules available for new pulls (onchain). */
  capsules: number;
  /** Tokens per capsule (human units). */
  perCapsule: number;
  /** Probability of drawing this token on the next pull, in bps. */
  oddsBps: number;
  /** Listed in the deployed machine. */
  listed: boolean;
}

/** The machine's live inventory, odds and amounts — read from the contract. */
export function useInventoryView() {
  const { machine, isLoading } = useOnchainMachine();
  const bps: Record<Rarity, number> = machine
    ? { legendary: machine.legendaryBps, rare: machine.rareBps, common: machine.commonBps }
    : { legendary: RARITY_META.legendary.bps, rare: RARITY_META.rare.bps, common: RARITY_META.common.bps };
  const active = machine?.rewards.filter((r) => r.active) ?? [];
  const availableIn = (r: Rarity) => active.filter((w) => w.rarity === r && w.capsules > 0).length;
  const byToken = new Map<string, TokenInventory>();
  for (const w of active) {
    const key = w.token.toLowerCase();
    const prev = byToken.get(key);
    const n = availableIn(w.rarity);
    byToken.set(key, {
      rarity: w.rarity,
      capsules: (prev?.capsules ?? 0) + w.capsules,
      perCapsule: Number(formatUnits(w.amountPerPull, w.decimals)),
      oddsBps: (prev?.oddsBps ?? 0) + (w.capsules > 0 && n ? bps[w.rarity] / n : 0),
      listed: true,
    });
  }
  return {
    loading: isLoading || !machine,
    bps,
    get(address: string): TokenInventory {
      const reg = REGISTRY.find((t) => t.address.toLowerCase() === address.toLowerCase());
      return byToken.get(address.toLowerCase()) ?? { rarity: reg?.rarity ?? "common", capsules: 0, perCapsule: reg?.quantity ?? 0, oddsBps: 0, listed: false };
    },
    tier(r: Rarity) {
      return { left: machine?.tierCapsules[r] ?? 0, tokens: active.filter((w) => w.rarity === r).length };
    },
    fundedCount: new Set(active.filter((w) => w.capsules > 0).map((w) => w.token.toLowerCase())).size,
  };
}
