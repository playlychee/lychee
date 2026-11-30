import { describe, expect, it } from "vitest";
import { ADDITIONS, REGISTRY, STOCKS } from "@/config/tokens";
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

  it("tokenised stocks are bought with native HYPE through plain pools", () => {
    for (const t of STOCKS) {
      const p = extraPool(t.address)!;
      expect(p.quoteToken).toBe("0x0000000000000000000000000000000000000000");
      expect(p.zeroForOne).toBe(true);
      expect(t.stock).toBeDefined();
    }
  });

  it("Montra launches are not on the allowlist", () => {
    expect(extraPool(REGISTRY[0].address)).toBeNull();
  });

  it("every non-Montra registry token has an allowlisted pool matching its market pair", () => {
    for (const t of [...ADDITIONS, ...STOCKS].filter((x) => x.market)) {
      const entry = (EXTRA_POOLS as Record<string, { poolId: string }>)[t.address.toLowerCase()];
      expect(entry, t.symbol).toBeDefined();
      expect(t.market!.url.toLowerCase().endsWith(entry.poolId.toLowerCase())).toBe(true);
    }
  });
});

describe("KNTQ route and spend ledger", () => {
  it("KNTQ is bought by spending WHYPE through the allowlisted KNTQ/WHYPE pool", async () => {
    const { quoteRoute, poolIdOf: id, QUOTE_POOLS, KNTQ } = await import("@/services/restock/pools.mjs");
    const r = quoteRoute(KNTQ)!;
    expect(r.zeroForOne).toBe(true);
    const p = (QUOTE_POOLS as Record<string, { poolId: string; key: object }>)[KNTQ.toLowerCase()];
    expect(id(p.key)).toBe(p.poolId);
    expect(quoteRoute("0x0000000000000000000000000000000000000001")).toBeNull();
  });

  it("spends only the subsidy plus what players paid, across restarts", async () => {
    const { mkdtempSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const { ledger } = await import("@/services/restock/restock.mjs");
    const file = join(mkdtempSync(join(tmpdir(), "ledger-")), "l.json");
    const e = (n: number) => BigInt(Math.round(n * 1e6)) * 10n ** 12n;
    const a = ledger(file, e(0.3));
    expect(a.credit()).toBe(e(0.3));
    a.add(e(0.25));
    a.earn(e(0.1));
    expect(a.credit()).toBe(e(0.15));
    const b = ledger(file, e(0.3)); // restart: nothing re-granted
    expect(b.credit()).toBe(e(0.15));
    const c = ledger(file, e(0.5)); // owner raises the budget by 0.2
    expect(c.credit()).toBe(e(0.35));
    expect(c.spent()).toBe(e(0.25));
  });
});
