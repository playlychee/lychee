/**
 * Re-verifies the token registry against Elysium and the Montra API.
 *
 *   pnpm verify:tokens
 *
 * For every entry in config/tokens.ts: reads symbol(), decimals() and totalSupply()
 * onchain, confirms the address is known to Montra with the same symbol, and prints
 * live liquidity signals. Exits non-zero on any mismatch. Transfer-behaviour testing
 * (fees, blocklists, rebasing) requires a funded fork test and is NOT performed here.
 */
import { createPublicClient, erc20Abi, formatUnits, http } from "viem";
import { readFileSync } from "node:fs";

const RPC = process.env.NEXT_PUBLIC_ELYSIUM_RPC_URL || "https://rpc.elysium.kinetiq.xyz";
const API = process.env.MARKET_DATA_API_URL || "https://api.montramarkets.xyz";
const src = readFileSync("config/tokens.ts", "utf8");
const entries = [...src.matchAll(/address: "(0x[0-9a-fA-F]{40})", symbol: "([^"]+)", name: "[^"]*", decimals: (\d+)/g)].map((m) => ({ address: m[1], symbol: m[2], decimals: Number(m[3]) }));

const client = createPublicClient({ transport: http(RPC) });
const chainId = await client.getChainId();
console.log(`chain ${chainId} via ${RPC}\n`);
let bad = 0;
for (const t of entries) {
  const c = { address: t.address, abi: erc20Abi };
  const [sym, dec, supply] = await Promise.all([
    client.readContract({ ...c, functionName: "symbol" }),
    client.readContract({ ...c, functionName: "decimals" }),
    client.readContract({ ...c, functionName: "totalSupply" }),
  ]);
  let m = null;
  try {
    m = await (await fetch(`${API}/api/tokens/${t.address}`)).json();
  } catch {}
  const okOnchain = sym === t.symbol && dec === t.decimals;
  const okApi = m?.address?.toLowerCase() === t.address.toLowerCase() && m?.symbol === t.symbol;
  if (!okOnchain || !okApi) bad++;
  console.log(
    `${okOnchain && okApi ? "✓" : "✗"} ${t.symbol.padEnd(10)} ${t.address}  onchain ${sym}/${dec}  supply ${Number(formatUnits(supply, dec)).toExponential(3)}  api ${okApi ? "match" : "MISMATCH"}  vol24h $${Math.round(m?.volume24hUsd ?? 0).toLocaleString()}  holders ${m?.holders ?? "?"}`,
  );
}
console.log(`\n${entries.length - bad}/${entries.length} verified. Transfer behaviour: not tested (see TOKEN_REGISTRY.md).`);
process.exit(bad ? 1 : 0);
