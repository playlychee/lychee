/**
 * Re-sizes reward capsules whose value has drifted out of their tier's band, so the restock
 * service can keep buying every token from pull proceeds.
 *
 *   node scripts/rewards-plan.mjs            # preview
 *   node scripts/rewards-plan.mjs --write    # update quantities in config/tokens.ts + rewards.json
 *
 * Tier value = TIER_VALUE_PULLS × the onchain pull price (defaults 5.4 / 1.35 / 0.48 pulls:
 * ≈ 94% average payout at the live odds). A token whose capsule is worth more than
 * MAX_CAPSULE_COST_X × its tier value (the restock service won't buy it) or less than
 * 1 / MAX_CAPSULE_COST_X of it is re-sized to the tier value at the current reference price
 * (Montra API, else Dexscreener — the same prices the restock service uses).
 * Apply onchain with scripts/rewards-sync-mainnet.sh.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createPublicClient, formatEther, http, parseAbi } from "viem";
import { referencePrices } from "../services/restock/prices.mjs";

const RPC = process.env.NEXT_PUBLIC_ELYSIUM_RPC_URL || "https://rpc.elysium.kinetiq.xyz";
const API = process.env.MARKET_DATA_API_URL || "https://api.montramarkets.xyz";
const MACHINE = process.env.MACHINE || "0xA1F37C7508fe8313134F755F980B27eAA500b703";
const X = Number(process.env.MAX_CAPSULE_COST_X || 2);
const [vl, vr, vc] = (process.env.TIER_VALUE_PULLS || "5.4,1.35,0.48").split(",").map(Number);
const PULLS = { legendary: vl, rare: vr, common: vc };
const write = process.argv.includes("--write");

const sig2 = (x) => {
  const p = 10 ** (Math.floor(Math.log10(x)) - 1);
  return Math.max(1, Math.round(x / p) * p);
};

const c = createPublicClient({ transport: http(RPC, { retryCount: 4 }) });
if ((await c.getChainId()) !== 99901) throw new Error("RPC is not Elysium mainnet");
const price = Number(formatEther(await c.readContract({ address: MACHINE, abi: parseAbi(["function price() view returns (uint96)"]), functionName: "price" })));

const path = "config/tokens.ts";
let src = readFileSync(path, "utf8");
const re = /address: "(0x[0-9a-fA-F]{40})", symbol: "([^"]+)", name: "[^"]*", decimals: \d+, quote: "[^"]+", rarity: "(common|rare|legendary)", quantity: ([\d_]+)/g;
const entries = [...src.matchAll(re)].map((m) => ({ address: m[1], symbol: m[2], rarity: m[3], qty: Number(m[4].replace(/_/g, "")), raw: m[0] }));
const ref = await referencePrices(API, entries.map((e) => e.address));
if (!ref.hypeUsd) throw new Error("no HYPE/USD reference price");
console.log(`pull ${price} HYPE · HYPE $${ref.hypeUsd.toFixed(2)} · band ${(1 / X).toFixed(2)}×–${X}× · prices: ${JSON.stringify(ref.sources)}\n`);

const changes = [];
for (const e of entries) {
  const px = ref.prices.get(e.address.toLowerCase());
  const tierHype = price * PULLS[e.rarity];
  if (!px) {
    console.log(`  ${e.symbol.padEnd(10)} no reference price — unchanged`);
    continue;
  }
  const valueHype = (e.qty * px) / ref.hypeUsd;
  const ratio = valueHype / tierHype;
  const out = ratio > X || ratio < 1 / X;
  const next = sig2((tierHype * ref.hypeUsd) / px);
  console.log(`  ${e.symbol.padEnd(10)} ${e.rarity.padEnd(9)} ${String(e.qty).padStart(9)} / capsule = ${ratio.toFixed(2)}× tier value${out ? `  → resize to ${next}` : ""}`);
  if (out && next !== e.qty) changes.push({ ...e, next });
}

if (!changes.length) {
  console.log("\nevery capsule is inside its band — nothing to resize");
} else if (write) {
  for (const ch of changes) src = src.replace(ch.raw, ch.raw.replace(/quantity: [\d_]+$/, `quantity: ${ch.next.toLocaleString("en-US").replace(/,/g, "_")}`));
  writeFileSync(path, src);
  execFileSync("node", ["scripts/rewards-config.mjs"], { stdio: "inherit" });
  console.log(`\nresized ${changes.map((c) => c.symbol).join(", ")} in ${path} and contracts/script/rewards.json`);
} else {
  console.log(`\n${changes.length} to resize — re-run with --write`);
}
