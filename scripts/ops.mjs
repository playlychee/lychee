/**
 * Lychee operational status CLI — READ-ONLY. Holds no keys and sends no transactions.
 *
 *   pnpm ops                         # uses .env / environment
 *   ELYSIUM_RPC_URL=… MACHINE_ADDRESS=0x… pnpm ops
 *
 * Reports: RPC health and chain ID, machine configuration and pause state, paid-pull
 * switch, per-tier inventory, every reward's capsules and token balance, escrow and
 * proceeds, pending settlements, recent contract events, market data freshness and
 * indexer reachability. Any state-changing action (funding, enabling paid pulls,
 * withdrawals) is done with Foundry from an authorised multisig — see DEPLOYMENT.md.
 */
import { createPublicClient, erc20Abi, formatEther, formatUnits, http, parseAbi } from "viem";
import { readFileSync, existsSync } from "node:fs";

// tiny .env loader (no dependency)
for (const f of [".env.local", ".env"]) {
  if (!existsSync(f)) continue;
  for (const line of readFileSync(f, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const RPC = process.env.ELYSIUM_RPC_URL_SERVER || process.env.NEXT_PUBLIC_ELYSIUM_RPC_URL || "https://rpc.elysium.kinetiq.xyz";
const EXPECTED = Number(process.env.NEXT_PUBLIC_CHAIN_ID || 99901);
const MACHINE = process.env.NEXT_PUBLIC_MACHINE_ADDRESS || process.env.MACHINE_ADDRESS || "";
const MARKET = process.env.MARKET_DATA_API_URL || "https://api.montramarkets.xyz";

const abi = parseAbi([
  "function paused() view returns (bool)",
  "function paidPullsEnabled() view returns (bool)",
  "function price() view returns (uint96)",
  "function legendaryBps() view returns (uint16)",
  "function rareBps() view returns (uint16)",
  "function configVersion() view returns (uint32)",
  "function settlementTimeout() view returns (uint64)",
  "function randomness() view returns (address)",
  "function pendingPulls() view returns (uint32)",
  "function escrowed() view returns (uint256)",
  "function proceeds() view returns (uint256)",
  "function tierCapsules(uint256) view returns (uint32)",
  "function isOpen() view returns (bool)",
  "function stats() view returns (uint64,uint64,uint64,uint32,uint32)",
  "function getRewards() view returns ((address token,uint8 rarity,bool active,uint32 capsules,uint128 amountPerPull)[])",
  "function owed(address) view returns (uint256)",
  "event PullRequested(uint256 indexed pullId, address indexed player, uint256 price, uint32 configVersion, bytes32 userSeed)",
  "event PullSettled(uint256 indexed pullId, address indexed player, uint256 indexed rewardId, address token, uint256 amount, uint8 rarity, bytes32 randomness)",
  "event PullRefunded(uint256 indexed pullId, address indexed player, uint256 amount)",
]);

const ok = (b) => (b ? "\x1b[32m✓\x1b[0m" : "\x1b[31m✗\x1b[0m");
const h = (s) => console.log(`\n\x1b[1m${s}\x1b[0m`);

const client = createPublicClient({ transport: http(RPC, { timeout: 10_000 }) });

h("Network");
const t0 = Date.now();
try {
  const [id, block] = await Promise.all([client.getChainId(), client.getBlockNumber()]);
  console.log(`  RPC        ${RPC}`);
  console.log(`  chain ID   ${id} ${ok(id === EXPECTED)} expected ${EXPECTED}`);
  console.log(`  block      ${block}  (${Date.now() - t0} ms)`);
} catch (e) {
  console.log(`  ${ok(false)} RPC unreachable: ${e.shortMessage ?? e.message}`);
}

h("Market data");
try {
  const t1 = Date.now();
  const r = await fetch(`${MARKET}/api/config`, { signal: AbortSignal.timeout(8000) });
  const j = await r.json();
  const hype = j.quotes?.find((q) => q.symbol === "HYPE");
  const age = hype?.usdAt ? Math.round((Date.now() - hype.usdAt) / 1000) : null;
  console.log(`  source     ${MARKET} ${ok(r.ok)} (${Date.now() - t1} ms)`);
  console.log(`  HYPE/USD   ${hype?.usd ?? "—"}  age ${age ?? "?"}s ${ok(age !== null && age < 300)}`);
} catch (e) {
  console.log(`  ${ok(false)} market data unavailable: ${e.message}`);
}

h("Machine");
if (!MACHINE) {
  console.log("  No machine address configured (NEXT_PUBLIC_MACHINE_ADDRESS). Pre-launch.");
  process.exit(0);
}
const read = (functionName, args) => client.readContract({ address: MACHINE, abi, functionName, args });
try {
  const [paused, paid, price, leg, rare, ver, timeout, rng, pending, escrowed, proceeds, open, stats, rewards] = await Promise.all([
    read("paused"), read("paidPullsEnabled"), read("price"), read("legendaryBps"), read("rareBps"), read("configVersion"),
    read("settlementTimeout"), read("randomness"), read("pendingPulls"), read("escrowed"), read("proceeds"), read("isOpen"), read("stats"), read("getRewards"),
  ]);
  const tiers = await Promise.all([0, 1, 2].map((i) => read("tierCapsules", [BigInt(i)])));
  console.log(`  address        ${MACHINE}`);
  console.log(`  paused         ${paused}`);
  console.log(`  paid pulls     ${paid ? "\x1b[33mENABLED\x1b[0m" : "disabled"}   open: ${open}`);
  console.log(`  config v${ver}     price ${formatEther(price)} HYPE · odds ${leg}/${rare}/${10000 - leg - rare} bps · timeout ${timeout}s`);
  console.log(`  randomness     ${rng}`);
  console.log(`  pending pulls  ${pending}   escrow ${formatEther(escrowed)} HYPE   proceeds ${formatEther(proceeds)} HYPE`);
  console.log(`  tiers          common ${tiers[0]} · rare ${tiers[1]} · legendary ${tiers[2]} capsules ${ok(tiers.every((t) => t > pending))}`);
  console.log(`  stats          requested ${stats[0]} · settled ${stats[1]} · players ${stats[2]} · active rewards ${stats[3]}`);

  h("Inventory (balance must cover capsules × amount + owed)");
  for (const [i, w] of rewards.entries()) {
    const [sym, dec, bal, owed] = await Promise.all([
      client.readContract({ address: w.token, abi: erc20Abi, functionName: "symbol" }).catch(() => "?"),
      client.readContract({ address: w.token, abi: erc20Abi, functionName: "decimals" }).catch(() => 18),
      client.readContract({ address: w.token, abi: erc20Abi, functionName: "balanceOf", args: [MACHINE] }),
      read("owed", [w.token]),
    ]);
    const need = BigInt(w.capsules) * w.amountPerPull + owed;
    console.log(`  #${i} ${String(sym).padEnd(10)} ${["common", "rare", "legendary"][w.rarity].padEnd(9)} ${w.active ? "active  " : "inactive"} ${String(w.capsules).padStart(5)} caps × ${formatUnits(w.amountPerPull, dec)}  bal ${formatUnits(bal, dec)} ${ok(bal >= need)}`);
  }

  h("Recent events (last 50k blocks)");
  const to = await client.getBlockNumber();
  const from = to > 50_000n ? to - 50_000n : 0n;
  const logs = await client.getContractEvents({ address: MACHINE, abi, fromBlock: from, toBlock: to });
  for (const l of logs.slice(-15)) console.log(`  ${l.blockNumber} ${l.eventName} ${JSON.stringify(l.args, (_, v) => (typeof v === "bigint" ? v.toString() : v))}`);
  if (!logs.length) console.log("  none");
  console.log(`\n  indexer reachable ${ok(true)} (getLogs succeeded for ${to - from} blocks)`);
} catch (e) {
  console.log(`  ${ok(false)} ${e.shortMessage ?? e.message}`);
  process.exit(1);
}
