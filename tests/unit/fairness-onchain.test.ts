import { describe, expect, it } from "vitest";
import { chainLink, randomnessFor, rarityFor, rarityRoll, selectReward, tokenPick } from "@/lib/fairness/onchain";

// Fixtures computed independently with Foundry's `cast` (abi-encode + keccak), mirroring the contracts.
const SEED = `0x${"11".repeat(32)}` as const;
const USER = `0x${"22".repeat(32)}` as const;
const ID = 7n;
const RAND = "0xda8fad87e0e80b2a447c1d961402de154af44a4dd6114eaea21775ce81b9b7b7";

describe("onchain outcome math", () => {
  it("matches HashChainRandomness: rand = keccak256(abi.encode(seed, userSeed, pullId))", () => {
    expect(randomnessFor(SEED, USER, ID)).toBe(RAND);
  });
  it("matches the hash-chain link keccak256(abi.encodePacked(seed))", () => {
    expect(chainLink(SEED)).toBe("0xb569321de72d0af89c2fb48a484de3fc9343f31600ae1f3e13d633cb48cbf816");
  });
  it("matches LycheeMachine._rarityFor", () => {
    expect(rarityRoll(RAND, ID)).toBe(1827);
    expect(rarityFor(1827, 500, 2500)).toBe(1); // rare: 500 <= 1827 < 3000
    expect(rarityFor(499, 500, 2500)).toBe(2);
    expect(rarityFor(500, 500, 2500)).toBe(1);
    expect(rarityFor(3000, 500, 2500)).toBe(0);
  });
  it("matches LycheeMachine._selectReward", () => {
    expect(tokenPick(RAND, ID, 5)).toBe(3);
    expect(tokenPick(RAND, ID, 3)).toBe(1);
    // Tier 1 rewards with capsules: ids 1, 4, 6 (id 2 inactive, id 5 empty) → pick index 1 → id 4.
    const rewards = [
      { rarity: 0, active: true, capsules: 3 },
      { rarity: 1, active: true, capsules: 2 },
      { rarity: 1, active: false, capsules: 2 },
      { rarity: 0, active: true, capsules: 3 },
      { rarity: 1, active: true, capsules: 1 },
      { rarity: 1, active: true, capsules: 0 },
      { rarity: 1, active: true, capsules: 4 },
    ];
    expect(selectReward(rewards, 1, RAND, ID)).toBe(4);
    expect(selectReward(rewards, 2, RAND, ID)).toBeNull();
  });
});
