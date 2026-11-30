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
import { formatUnits, parseUnits } from "viem";

const scaleArg = process.argv.indexOf("--capsule-scale");
const scale = scaleArg > -1 ? Number(process.argv[scaleArg + 1]) : 1;
if (!(scale > 0)) throw new Error("--capsule-scale must be > 0");
const tierArg = process.argv.indexOf("--per-tier");
const perTier = tierArg > -1 ? Object.fromEntries(process.argv[tierArg + 1].split(",").map((kv) => { const [k, v] = kv.split("="); return [k, Number(v)]; })) : null;
if (perTier && !["legendary", "rare", "common"].every((k) => Number.isInteger(perTier[k]) && perTier[k] > 0)) throw new Error("--per-tier needs legendary=N,rare=N,common=N (N ≥ 1)");

const src = readFileSync("config/tokens.ts", "utf8");
const re = /address: "(0x[0-9a-fA-F]{40})", symbol: "([^"]+)", name: "[^"]*", decimals: (\d+), quote: "[^"]+", rarity: "(common|rare|legendary)", quantity: ([\d_.]+)/g;
const RARITY = { common: 0, rare: 1, legendary: 2 };
const DEFAULT_TIER = { legendary: 1, rare: 2, common: 3 };
const rewards = [...src.matchAll(re)].map((m) => {
  const decimals = Number(m[3]);
  return {
    symbol: m[2],
    token: m[1],
    rarity: RARITY[m[4]],
    amountPerPull: parseUnits(m[5].replace(/_/g, ""), decimals).toString(),
    decimals,
    capsules: Math.max(1, Math.round((perTier ?? DEFAULT_TIER)[m[4]] * scale)),
  };
});
if (rewards.length === 0) throw new Error("no tokens parsed from config/tokens.ts");
// Foundry's JSON decoding is happiest with alphabetically ordered keys.
const ordered = rewards.map((r) => ({ amountPerPull: r.amountPerPull, capsules: r.capsules, rarity: r.rarity, symbol: r.symbol, token: r.token }));
// amountPerPull is written as a bare JSON integer: forge's vm.parseJson decodes quoted numbers
// that fit in 64 bits as strings, which corrupts the struct decode (a 0.0059-token amount read as 160).
// JS readers must not JSON.parse it naively — see readRewards() in scripts/rewards-json.mjs.
const json = JSON.stringify({ rewards: ordered }, null, 2).replace(/"amountPerPull": "(\d+)"/g, '"amountPerPull": $1');
writeFileSync("contracts/script/rewards.json", json + "\n");
console.log(`wrote ${rewards.length} rewards (${perTier ? `per tier ${JSON.stringify(perTier)}` : `capsule scale ${scale}`}) to contracts/script/rewards.json`);
for (const r of rewards) console.log(`  ${r.symbol.padEnd(10)} rarity ${r.rarity}  ${formatUnits(BigInt(r.amountPerPull), r.decimals)}/capsule × ${r.capsules}  = ${formatUnits(BigInt(r.amountPerPull) * BigInt(r.capsules), r.decimals)} total`);
