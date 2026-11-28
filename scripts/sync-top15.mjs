/**
 * Re-syncs the token registry (config/tokens.ts) to Montra's current top 15 by market cap.
 * Run it only when you choose to refresh the list — the registry is a fixed snapshot.
 *
 *   node scripts/sync-top15.mjs            # preview
 *   node scripts/sync-top15.mjs --write    # rewrite config/tokens.ts
 *
 * For every token: address from the Montra API, symbol/decimals read onchain, pool found via
 * Montra's LaunchLens and its hook checked against the Montra registry (isKnownHook).
 * Rarity by rank: #1–2 legendary, #3–6 rare, #7–15 common. Quantity per capsule is sized from
 * the live USD price to the tier's target value, so a 0.01 HYPE pull pays ≈ 94% on average.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createPublicClient, erc20Abi, http, stringToHex } from "viem";

const RPC = process.env.NEXT_PUBLIC_ELYSIUM_RPC_URL || "https://rpc.elysium.kinetiq.xyz";
const API = process.env.MARKET_DATA_API_URL || "https://api.montramarkets.xyz";
const REGISTRY = "0xF1E2FA75422F889e565F3142bdbf60B28dce2aa7";
const TARGET_USD = { legendary: 3.4, rare: 0.85, common: 0.3 }; // per capsule
const DEMO_CAPSULES = { legendary: 12, rare: 40, common: 60 };
const write = process.argv.includes("--write");

const lensAbi = JSON.parse(readFileSync("services/restock/abis/LaunchLens.json", "utf8"));
const regAbi = JSON.parse(readFileSync("services/restock/abis/LaunchpadRegistry.json", "utf8"));
const c = createPublicClient({ transport: http(RPC) });
if ((await c.getChainId()) !== 99901) throw new Error("RPC is not Elysium mainnet");
const lens = await c.readContract({ address: REGISTRY, abi: regAbi, functionName: "get", args: [stringToHex("lens", { size: 32 })] });

const { tokens } = await (await fetch(`${API}/api/tokens?sort=mcap&limit=15`)).json();
if (tokens.length !== 15) throw new Error("expected 15 tokens");
const sig2 = (x) => {
  const p = 10 ** (Math.floor(Math.log10(x)) - 1);
  return Math.max(1, Math.round(x / p) * p);
};

const rows = [];
for (const [i, t] of tokens.entries()) {
  const [symbol, decimals] = await Promise.all([
    c.readContract({ address: t.address, abi: erc20Abi, functionName: "symbol" }),
    c.readContract({ address: t.address, abi: erc20Abi, functionName: "decimals" }),
  ]);
  if (symbol !== t.symbol) throw new Error(`${t.address}: onchain symbol ${symbol} ≠ API ${t.symbol}`);
  const view = await c.readContract({ address: lens, abi: lensAbi, functionName: "tokenView", args: [t.address] });
  const known = await c.readContract({ address: REGISTRY, abi: regAbi, functionName: "isKnownHook", args: [view.key.hooks] });
  if (!known) throw new Error(`${symbol}: pool hook ${view.key.hooks} is not a Montra hook`);
  const rarity = i < 2 ? "legendary" : i < 6 ? "rare" : "common";
  const qty = sig2(TARGET_USD[rarity] / t.priceUsd);
  rows.push({ rank: i + 1, address: t.address.toLowerCase(), symbol, name: t.name.replace(/"/g, "'"), decimals, quote: t.quote.symbol, rarity, qty, usd: qty * t.priceUsd });
}

for (const r of rows) console.log(`#${String(r.rank).padStart(2)} ${r.symbol.padEnd(10)} ${r.rarity.padEnd(9)} ${String(r.qty).padStart(9)} / capsule ≈ $${r.usd.toFixed(2)}  quote ${r.quote}`);

if (write) {
  const p = "config/tokens.ts";
  const src = readFileSync(p, "utf8");
  const start = src.indexOf("export const REGISTRY: RegistryToken[] = [");
  const end = src.indexOf("];", start) + 2;
  const body = ["export const REGISTRY: RegistryToken[] = ["];
  for (const tier of ["legendary", "rare", "common"]) {
    body.push(`  // ${tier[0].toUpperCase()}${tier.slice(1)}`);
    for (const r of rows.filter((x) => x.rarity === tier)) {
      body.push(
        `  { address: "${r.address}", symbol: "${r.symbol}", name: "${r.name}", decimals: ${r.decimals}, quote: "${r.quote}", rarity: "${r.rarity}", demoQuantity: ${r.qty.toLocaleString("en-US").replace(/,/g, "_")}, demoCapsules: ${DEMO_CAPSULES[tier]}, verified: v },`,
      );
    }
  }
  body.push("];");
  const stamp = `Montra top 15 by market cap, snapshot ${new Date().toISOString().slice(0, 10)}`;
  let out = src.slice(0, start) + body.join("\n") + src.slice(end);
  out = out.replace(/\/\/ SNAPSHOT:.*\n/, "").replace("export const REGISTRY: RegistryToken[] = [", `// SNAPSHOT: ${stamp}\nexport const REGISTRY: RegistryToken[] = [`);
  writeFileSync(p, out);
  console.log(`\nwrote ${p} (${stamp})`);
}
