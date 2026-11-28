/**
 * Builds contracts/script/rewards.json — the reward list FundRewards.s.sol lists and funds —
 * from config/tokens.ts (single source of truth for addresses, decimals and rarity).
 *
 *   node scripts/rewards-config.mjs [--capsule-scale 1]
 *   node scripts/rewards-config.mjs --per-tier legendary=1,rare=2,common=3
 *
 * amountPerPull = quantity × 10^decimals; capsules per token by rarity tier
 * (default legendary 1, rare 2, common 3; --per-tier to change, --capsule-scale to multiply).
 * Edit the JSON by hand afterwards if you want different per-token capsule counts.
 */
import { readFileSync, writeFileSync } from "node:fs";

const scaleArg = process.argv.indexOf("--capsule-scale");
const scale = scaleArg > -1 ? Number(process.argv[scaleArg + 1]) : 1;
if (!(scale > 0)) throw new Error("--capsule-scale must be > 0");
const tierArg = process.argv.indexOf("--per-tier");
const perTier = tierArg > -1 ? Object.fromEntries(process.argv[tierArg + 1].split(",").map((kv) => { const [k, v] = kv.split("="); return [k, Number(v)]; })) : null;
if (perTier && !["legendary", "rare", "common"].every((k) => Number.isInteger(perTier[k]) && perTier[k] > 0)) throw new Error("--per-tier needs legendary=N,rare=N,common=N (N ≥ 1)");

const src = readFileSync("config/tokens.ts", "utf8");
const re = /address: "(0x[0-9a-fA-F]{40})", symbol: "([^"]+)", name: "[^"]*", decimals: (\d+), quote: "[^"]+", rarity: "(common|rare|legendary)", quantity: ([\d_]+)/g;
const RARITY = { common: 0, rare: 1, legendary: 2 };
const DEFAULT_TIER = { legendary: 1, rare: 2, common: 3 };
const rewards = [...src.matchAll(re)].map((m) => {
  const decimals = Number(m[3]);
  const qty = BigInt(m[5].replace(/_/g, ""));
  return {
    symbol: m[2],
    token: m[1],
    rarity: RARITY[m[4]],
    amountPerPull: (qty * 10n ** BigInt(decimals)).toString(),
    capsules: Math.max(1, Math.round((perTier ?? DEFAULT_TIER)[m[4]] * scale)),
  };
});
if (rewards.length === 0) throw new Error("no tokens parsed from config/tokens.ts");
// Foundry's JSON decoding is happiest with alphabetically ordered keys.
const ordered = rewards.map((r) => ({ amountPerPull: r.amountPerPull, capsules: r.capsules, rarity: r.rarity, symbol: r.symbol, token: r.token }));
writeFileSync("contracts/script/rewards.json", JSON.stringify({ rewards: ordered }, null, 2) + "\n");
console.log(`wrote ${rewards.length} rewards (${perTier ? `per tier ${JSON.stringify(perTier)}` : `capsule scale ${scale}`}) to contracts/script/rewards.json`);
for (const r of rewards) console.log(`  ${r.symbol.padEnd(10)} rarity ${r.rarity}  ${BigInt(r.amountPerPull) / 10n ** 18n}/capsule × ${r.capsules}  = ${(BigInt(r.amountPerPull) * BigInt(r.capsules)) / 10n ** 18n} total`);
