import { describe, expect, it } from "vitest";
import { commitmentFor, deriveRolls, fromHex, pickToken, rarityFromRoll, sha256Hex, toHex } from "@/lib/fairness/rng";
import { DEFAULT_BANDS } from "@/lib/machine/engine";

const SEED = "a3f1c2d4e5f60718293a4b5c6d7e8f90a3f1c2d4e5f60718293a4b5c6d7e8f90";

describe("hex helpers", () => {
  it("round-trips", () => {
    expect(toHex(fromHex(SEED))).toBe(SEED);
  });
  it("rejects invalid hex", () => {
    expect(() => fromHex("xyz")).toThrow();
    expect(() => fromHex("abc")).toThrow();
  });
});

describe("commitment", () => {
  it("is sha256 of the raw seed bytes", async () => {
    expect(await commitmentFor(SEED)).toBe(await sha256Hex(fromHex(SEED)));
  });
  it("matches a known SHA-256 vector", async () => {
    expect(await sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});

describe("deriveRolls", () => {
  it("is deterministic", async () => {
    const a = await deriveRolls(SEED, "client", 7);
    const b = await deriveRolls(SEED, "client", 7);
    expect(a).toEqual(b);
  });
  it("changes with every input", async () => {
    const base = await deriveRolls(SEED, "client", 7);
    expect((await deriveRolls(SEED, "client", 8)).digest).not.toBe(base.digest);
    expect((await deriveRolls(SEED, "other", 7)).digest).not.toBe(base.digest);
    expect((await deriveRolls(SEED.replace(/^a/, "b"), "client", 7)).digest).not.toBe(base.digest);
  });
  it("keeps rarity rolls within 0..9999", async () => {
    for (let n = 0; n < 200; n++) {
      const r = await deriveRolls(SEED, "c", n);
      expect(r.rarityRoll).toBeGreaterThanOrEqual(0);
      expect(r.rarityRoll).toBeLessThan(10_000);
    }
  });
  it("approximates the published distribution", async () => {
    const counts = { legendary: 0, rare: 0, common: 0 };
    const N = 4000;
    for (let n = 0; n < N; n++) counts[rarityFromRoll((await deriveRolls(SEED, "dist", n)).rarityRoll, DEFAULT_BANDS)]++;
    expect(counts.legendary / N).toBeGreaterThan(0.03);
    expect(counts.legendary / N).toBeLessThan(0.07);
    expect(counts.rare / N).toBeGreaterThan(0.22);
    expect(counts.rare / N).toBeLessThan(0.28);
    expect(counts.common / N).toBeGreaterThan(0.66);
    expect(counts.common / N).toBeLessThan(0.74);
  });
});

describe("rarityFromRoll", () => {
  it("uses exact band boundaries", () => {
    expect(rarityFromRoll(0, DEFAULT_BANDS)).toBe("legendary");
    expect(rarityFromRoll(499, DEFAULT_BANDS)).toBe("legendary");
    expect(rarityFromRoll(500, DEFAULT_BANDS)).toBe("rare");
    expect(rarityFromRoll(2999, DEFAULT_BANDS)).toBe("rare");
    expect(rarityFromRoll(3000, DEFAULT_BANDS)).toBe("common");
    expect(rarityFromRoll(9999, DEFAULT_BANDS)).toBe("common");
  });
  it("rejects bands that do not sum to 10000", () => {
    expect(() => rarityFromRoll(0, { legendary: 500, rare: 2500, common: 6000 })).toThrow();
  });
});

describe("pickToken", () => {
  it("sorts by address so order of input never matters", () => {
    const a = [{ address: "0xbb" }, { address: "0xAA" }, { address: "0xcc" }];
    const b = [...a].reverse();
    for (let roll = 0; roll < 6; roll++) expect(pickToken(a, roll)).toEqual(pickToken(b, roll));
    expect(pickToken(a, 0)?.address).toBe("0xAA");
  });
  it("returns null for an empty tier", () => {
    expect(pickToken([], 3)).toBeNull();
  });
});
