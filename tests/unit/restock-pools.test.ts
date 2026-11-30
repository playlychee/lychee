import { describe, expect, it } from "vitest";
import { ADDITIONS, REGISTRY } from "@/config/tokens";
import { EXTRA_POOLS, extraPool, poolIdOf } from "@/services/restock/pools.mjs";

describe("restock pool allowlist", () => {
  it("every allowlisted key hashes to its recorded Uniswap v4 pool id", () => {
    for (const p of Object.values(EXTRA_POOLS) as { poolId: string; key: object }[]) {
      expect(poolIdOf(p.key).toLowerCase()).toBe(p.poolId.toLowerCase());
    }
  });

  it("Melyon is bought by spending KNTQ (currency1 → currency0)", () => {
    const p = extraPool("0x2449631E56494CFD6B54486CFAEEFB2E6473CF05")!;
    expect(p.zeroForOne).toBe(false);
    expect(p.quoteToken.toLowerCase()).toBe("0xe45a355d9e9cad2ad85f2d03e3ee3102a036acf0");
  });

  it("Montra launches are not on the allowlist", () => {
    expect(extraPool(REGISTRY[0].address)).toBeNull();
  });

  it("every non-Montra registry token has an allowlisted pool matching its market pair", () => {
    for (const t of ADDITIONS.filter((x) => x.market)) {
      const entry = (EXTRA_POOLS as Record<string, { poolId: string }>)[t.address.toLowerCase()];
      expect(entry, t.symbol).toBeDefined();
      expect(t.market!.url.toLowerCase().endsWith(entry.poolId.toLowerCase())).toBe(true);
    }
  });
});
