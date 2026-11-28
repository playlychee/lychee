"use client";

import { formatUnits } from "viem";
import { RARITIES, RARITY_META, type Rarity } from "@/config/machine";
import { REGISTRY } from "@/config/tokens";
import { freshDemoInventory, tokenProbabilityBps } from "@/lib/machine/engine";
import { useDemoState } from "./use-demo-machine";
import { useOnchainMachine } from "./use-onchain-machine";

export interface TokenInventory {
  rarity: Rarity;
  /** Capsules still available for new pulls. */
  capsules: number;
  /** Tokens per capsule (human units). */
  perCapsule: number;
  /** Probability of drawing this token on the next pull, in bps. */
  oddsBps: number;
  /** Listed in the deployed machine (always true for the demo). */
  listed: boolean;
}

/**
 * One view of the reward inventory for every pool display:
 *   - a deployed machine → the contract's live inventory, odds and amounts
 *   - otherwise          → the browser's demo allocation
 */
export function useInventoryView() {
  const demo = useDemoState();
  const { configured, machine, isLoading } = useOnchainMachine();

  if (configured) {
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
      source: "onchain" as const,
      loading: isLoading || !machine,
      bps,
      get(address: string): TokenInventory {
        const reg = REGISTRY.find((t) => t.address.toLowerCase() === address.toLowerCase());
        return byToken.get(address.toLowerCase()) ?? { rarity: reg?.rarity ?? "common", capsules: 0, perCapsule: 0, oddsBps: 0, listed: false };
      },
      tier(r: Rarity) {
        const rows = active.filter((w) => w.rarity === r);
        return { left: machine?.tierCapsules[r] ?? 0, total: null as number | null, tokens: rows.length };
      },
      fundedCount: new Set(active.filter((w) => w.capsules > 0).map((w) => w.token.toLowerCase())).size,
    };
  }

  const inv = demo?.inventory ?? freshDemoInventory();
  return {
    source: "demo" as const,
    loading: false,
    bps: { legendary: RARITY_META.legendary.bps, rare: RARITY_META.rare.bps, common: RARITY_META.common.bps } as Record<Rarity, number>,
    get(address: string): TokenInventory {
      const t = REGISTRY.find((x) => x.address.toLowerCase() === address.toLowerCase())!;
      return { rarity: t.rarity, capsules: inv[address.toLowerCase()] ?? 0, perCapsule: t.demoQuantity, oddsBps: tokenProbabilityBps(t, inv), listed: true };
    },
    tier(r: Rarity) {
      const rows = REGISTRY.filter((t) => t.rarity === r);
      return { left: rows.reduce((s, t) => s + (inv[t.address.toLowerCase()] ?? 0), 0), total: rows.reduce((s, t) => s + t.demoCapsules, 0) as number | null, tokens: rows.length };
    },
    fundedCount: 0,
  };
}

export const ALL_RARITIES = RARITIES;
