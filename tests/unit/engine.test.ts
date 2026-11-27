import { describe, expect, it } from "vitest";
import { RARITY_META } from "@/config/machine";
import { REGISTRY } from "@/config/tokens";
import { availableIn, freshDemoInventory, machineAvailability, resolveOutcome, tierCapsules, tokenProbabilityBps } from "@/lib/machine/engine";
import { filterTokens } from "@/lib/machine/filters";

const SEED = "00".repeat(31) + "01";

describe("registry", () => {
  it("has unique, lowercase-comparable 20-byte addresses", () => {
    const set = new Set(REGISTRY.map((t) => t.address.toLowerCase()));
    expect(set.size).toBe(REGISTRY.length);
    for (const t of REGISTRY) expect(t.address).toMatch(/^0x[0-9a-f]{40}$/);
  });
  it("covers every rarity tier", () => {
    for (const r of ["common", "rare", "legendary"] as const) expect(REGISTRY.some((t) => t.rarity === r)).toBe(true);
  });
  it("publishes odds that sum to 10000 bps", () => {
    expect(RARITY_META.common.bps + RARITY_META.rare.bps + RARITY_META.legendary.bps).toBe(10_000);
  });
});

describe("machine availability", () => {
  it("is open with a fresh inventory", () => {
    expect(machineAvailability(freshDemoInventory()).open).toBe(true);
  });
  it("closes — instead of re-weighting — when any tier is empty", () => {
    const inv = freshDemoInventory();
    for (const t of REGISTRY.filter((t) => t.rarity === "legendary")) inv[t.address.toLowerCase()] = 0;
    const a = machineAvailability(inv);
    expect(a.open).toBe(false);
    expect(a.emptyTiers).toEqual(["legendary"]);
  });
  it("counts tier capsules", () => {
    const inv = freshDemoInventory();
    expect(tierCapsules("legendary", inv)).toBe(REGISTRY.filter((t) => t.rarity === "legendary").reduce((s, t) => s + t.demoCapsules, 0));
  });
});

describe("resolveOutcome", () => {
  it("is deterministic and picks an available token of the rolled rarity", async () => {
    const inv = freshDemoInventory();
    const a = await resolveOutcome({ serverSeed: SEED, clientSeed: "x", nonce: 3, inventory: inv });
    const b = await resolveOutcome({ serverSeed: SEED, clientSeed: "x", nonce: 3, inventory: inv });
    expect(a).toEqual(b);
    expect(a.token.rarity).toBe(a.rarity);
    expect(a.quantity).toBe(a.token.demoQuantity);
  });
  it("never selects a token with no capsules left", async () => {
    const inv = freshDemoInventory();
    // leave exactly one token per tier
    for (const r of ["common", "rare", "legendary"] as const) {
      const ts = REGISTRY.filter((t) => t.rarity === r);
      ts.slice(1).forEach((t) => (inv[t.address.toLowerCase()] = 0));
    }
    for (let n = 0; n < 40; n++) {
      const o = await resolveOutcome({ serverSeed: SEED, clientSeed: "y", nonce: n, inventory: inv });
      expect(inv[o.token.address.toLowerCase()]).toBeGreaterThan(0);
      expect(o.candidates).toHaveLength(1);
    }
  });
  it("throws when the machine is closed", async () => {
    const inv = freshDemoInventory();
    for (const t of REGISTRY.filter((t) => t.rarity === "rare")) inv[t.address.toLowerCase()] = 0;
    await expect(resolveOutcome({ serverSeed: SEED, clientSeed: "z", nonce: 0, inventory: inv })).rejects.toThrow(/closed/i);
  });
});

describe("per-token probability", () => {
  it("splits each tier equally among available tokens and sums to 100%", () => {
    const inv = freshDemoInventory();
    const total = REGISTRY.reduce((s, t) => s + tokenProbabilityBps(t, inv), 0);
    expect(Math.round(total)).toBe(10_000);
    const legend = REGISTRY.filter((t) => t.rarity === "legendary");
    expect(tokenProbabilityBps(legend[0], inv)).toBe(500 / legend.length);
    expect(availableIn("legendary", inv)).toHaveLength(legend.length);
  });
});

describe("reward pool filters", () => {
  const inv = freshDemoInventory();
  it("filters by rarity", () => {
    expect(filterTokens(REGISTRY, "legendary", "", inv).every((t) => t.rarity === "legendary")).toBe(true);
  });
  it("searches symbol, name and address", () => {
    expect(filterTokens(REGISTRY, "all", "montra", inv).map((t) => t.symbol)).toEqual(["MONTRA"]);
    expect(filterTokens(REGISTRY, "all", "jellysium", inv).map((t) => t.symbol)).toEqual(["JELLY"]);
    expect(filterTokens(REGISTRY, "all", "0xc6333959", inv).map((t) => t.symbol)).toEqual(["TAIL"]);
  });
  it("separates available from temporarily unavailable", () => {
    const i2 = { ...inv, [REGISTRY[0].address.toLowerCase()]: 0 };
    expect(filterTokens(REGISTRY, "unavailable", "", i2).map((t) => t.symbol)).toEqual([REGISTRY[0].symbol]);
    expect(filterTokens(REGISTRY, "available", "", i2)).toHaveLength(REGISTRY.length - 1);
  });
});
