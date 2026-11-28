/**
 * Mainnet launch rehearsal on a LOCAL FORK of Elysium mainnet (chain 99901).
 * Nothing is broadcast to the real network.
 *
 *   node scripts/fork-rehearsal.mjs [--pulls 30]
 *
 * 1. Forks mainnet with anvil and deploys exactly as the real launch would (mainnet guard on).
 * 2. Acquires the 14 real reward tokens by impersonating existing holders (fork only).
 * 3. Runs FundRewards.s.sol — proves every real token transfers IN exactly (no fees/rebasing).
 * 4. Withdraws one capsule of every reward — proves every token transfers OUT exactly.
 * 5. Enables paid pulls, makes N pulls, settles each with the reveal service, claims rewards.
 * 6. Reports gas per step and the HYPE cost at the live base fee.
 */
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createPublicClient, createWalletClient, erc20Abi, formatEther, formatUnits, http, parseAbi, parseEther } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

const FORK_RPC = process.env.ELYSIUM_FORK_RPC || "https://rpc.elysium.kinetiq.xyz";
const PORT = 8547;
const RPC = `http://127.0.0.1:${PORT}`;
const DEPLOYER = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266"; // anvil #0 (unlocked on the fork)
const PLAYER = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8"; // anvil #1
const PULLS = Number(process.argv[process.argv.indexOf("--pulls") + 1] || 30) || 30;
const API = "https://api.montramarkets.xyz";

const log = (m) => console.log(`\x1b[2m[rehearsal]\x1b[0m ${m}`);
const procs = [];
const cleanup = () => procs.forEach((p) => p.kill("SIGTERM"));
process.on("SIGINT", () => (cleanup(), process.exit(130)));

const run = (cmd, args, env = {}) => {
  const r = spawnSync(cmd, args, { encoding: "utf8", env: { ...process.env, ...env } });
  if (r.status !== 0) throw new Error(`${cmd} ${args.slice(0, 3).join(" ")} failed:\n${r.stdout}\n${r.stderr}`);
  return r.stdout;
};

const machineAbi = parseAbi([
  "function setPaidPullsEnabled(bool)",
  "function pull(bytes32) payable returns (uint256)",
  "function price() view returns (uint96)",
  "function claim(address)",
  "function claimable(address,address) view returns (uint256)",
  "function withdrawInventory(uint256,uint32,address)",
  "function getRewards() view returns ((address token,uint8 rarity,bool active,uint32 capsules,uint128 amountPerPull)[])",
  "function tierCapsules(uint256) view returns (uint32)",
  "function stats() view returns (uint64,uint64,uint64,uint32,uint32)",
  "function isOpen() view returns (bool)",
  "event PullSettled(uint256 indexed pullId, address indexed player, uint256 indexed rewardId, address token, uint256 amount, uint8 rarity, bytes32 randomness)",
]);

const gas = {};
const track = (k, receipt) => {
  gas[k] ??= { n: 0, total: 0n };
  gas[k].n++;
  gas[k].total += receipt.gasUsed;
};

try {
  log(`forking ${FORK_RPC}`);
  // The public Elysium RPC rate-limits; throttle and retry fork-state fetches so a 429 can't
// masquerade as a contract revert.
procs.push(
  spawn("anvil", ["--fork-url", FORK_RPC, "--port", String(PORT), "--silent", "--compute-units-per-second", "60", "--retries", "12", "--fork-retry-backoff", "1500", "--timeout", "60000"], { stdio: "ignore" }),
);
  const pub = createPublicClient({ transport: http(RPC, { timeout: 60_000 }) });
  for (let i = 0; i < 120; i++) {
    try {
      await pub.getChainId();
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  const chainId = await pub.getChainId();
  const baseFee = (await pub.getBlock()).baseFeePerGas ?? 500_000_000n;
  log(`fork up: chain ${chainId}, block ${await pub.getBlockNumber()}, base fee ${formatUnits(baseFee, 9)} gwei`);
  if (chainId !== 99901) throw new Error("fork is not Elysium mainnet");

  // --- deploy, exactly as on mainnet --------------------------------------------------
  mkdirSync(".secrets", { recursive: true });
  writeFileSync(".secrets/rehearsal-chain.json", run("node", ["scripts/hashchain.mjs", "400"]));
  const chainFile = JSON.parse(readFileSync(".secrets/rehearsal-chain.json", "utf8"));
  const revealerKey = generatePrivateKey();
  const revealer = privateKeyToAccount(revealerKey);
  await pub.request({ method: "anvil_setBalance", params: [revealer.address, `0x${parseEther("1").toString(16)}`] });

  log("deploying (mainnet guard ON, LYCHEE_ALLOW_MAINNET=I_UNDERSTAND)");
  run("forge", ["script", "contracts/script/Deploy.s.sol", "--tc", "Deploy", "--rpc-url", RPC, "--broadcast", "--unlocked", "--sender", DEPLOYER, "--slow", "--gas-estimate-multiplier", "200"], {
    LYCHEE_ALLOW_MAINNET: "I_UNDERSTAND",
    CHAIN_HEAD: chainFile.head,
    REVEALER_ADDRESS: revealer.address,
  });
  const bc = JSON.parse(readFileSync("broadcast/Deploy.s.sol/99901/run-latest.json", "utf8"));
  const machine = bc.transactions.find((t) => t.transactionType === "CREATE" && t.contractName === "LycheeMachine").contractAddress;
  const rng = bc.transactions.find((t) => t.transactionType === "CREATE" && t.contractName === "HashChainRandomness").contractAddress;
  const deployGas = bc.receipts.reduce((s, r) => s + BigInt(r.gasUsed), 0n);
  gas.deploy = { n: bc.receipts.length, total: deployGas };
  log(`machine ${machine}, randomness ${rng}`);

  // --- acquire real tokens from holders (fork only) -----------------------------------
  const rewards = JSON.parse(readFileSync("contracts/script/rewards.json", "utf8")).rewards;
  for (const r of rewards) {
    const need = BigInt(r.amountPerPull) * BigInt(r.capsules);
    const { holders } = await (await fetch(`${API}/api/tokens/${r.token}/holders?limit=10`)).json();
    let done = false;
    for (const h of holders) {
      const bal = await pub.readContract({ address: r.token, abi: erc20Abi, functionName: "balanceOf", args: [h.address] });
      if (bal < need) continue;
      await pub.request({ method: "anvil_impersonateAccount", params: [h.address] });
      await pub.request({ method: "anvil_setBalance", params: [h.address, `0x${parseEther("1").toString(16)}`] });
      const w = createWalletClient({ account: h.address, transport: http(RPC) });
      const before = await pub.readContract({ address: r.token, abi: erc20Abi, functionName: "balanceOf", args: [DEPLOYER] });
      let ok = false;
      try {
        const hash = await w.writeContract({ address: r.token, abi: erc20Abi, functionName: "transfer", args: [DEPLOYER, need], chain: null, gas: 500_000n });
        const rc = await pub.waitForTransactionReceipt({ hash });
        const after = await pub.readContract({ address: r.token, abi: erc20Abi, functionName: "balanceOf", args: [DEPLOYER] });
        ok = rc.status === "success" && after - before === need;
        if (!ok) log(`  ${r.symbol}: transfer from ${h.address} status=${rc.status} received=${after - before}`);
      } catch (e) {
        log(`  ${r.symbol}: transfer from ${h.address} failed: ${(e.shortMessage ?? e.message).split("\n")[0]}`);
      }
      await pub.request({ method: "anvil_stopImpersonatingAccount", params: [h.address] });
      if (ok) {
        done = true;
        break;
      }
    }
    if (!done) throw new Error(`no holder with enough ${r.symbol}`);
  }
  log("acquired all 14 reward tokens on the fork");

  // --- fund (proves exact inbound transfers) ------------------------------------------
  log("running FundRewards.s.sol");
  run("forge", ["script", "contracts/script/FundRewards.s.sol", "--tc", "FundRewards", "--rpc-url", RPC, "--broadcast", "--unlocked", "--sender", DEPLOYER, "--slow", "--gas-estimate-multiplier", "200"], {
    LYCHEE_ALLOW_MAINNET: "I_UNDERSTAND",
    MACHINE: machine,
  });
  const fb = JSON.parse(readFileSync("broadcast/FundRewards.s.sol/99901/run-latest.json", "utf8"));
  gas.fund = { n: fb.receipts.length, total: fb.receipts.reduce((s, r) => s + BigInt(r.gasUsed), 0n) };
  const onchain = await pub.readContract({ address: machine, abi: machineAbi, functionName: "getRewards" });
  log(`listed ${onchain.length} rewards; every addInventory passed the exact-amount check (no fee-on-transfer)`);

  // --- outbound exactness: withdraw one capsule of each reward ------------------------
  const admin = createWalletClient({ account: DEPLOYER, transport: http(RPC) });
  const sink = privateKeyToAccount(generatePrivateKey()).address;
  const outbound = [];
  const skipOutbound = process.argv.includes("--skip-outbound"); // keeps a 1-capsule tier intact
  for (const [id, w] of skipOutbound ? [] : onchain.entries()) {
    const before = await pub.readContract({ address: w.token, abi: erc20Abi, functionName: "balanceOf", args: [sink] });
    const hash = await admin.writeContract({ address: machine, abi: machineAbi, functionName: "withdrawInventory", args: [BigInt(id), 1, sink], chain: null });
    let rc = await pub.waitForTransactionReceipt({ hash });
    if (rc.status !== "success") {
      // Capture the reason, then retry once: a genuine token problem fails again.
      const why = await pub.simulateContract({ account: DEPLOYER, address: machine, abi: machineAbi, functionName: "withdrawInventory", args: [BigInt(id), 1, sink] }).then(() => "simulation now succeeds").catch((e) => e.shortMessage ?? e.message);
      log(`  withdraw #${id} reverted (${why}); retrying once`);
      rc = await pub.waitForTransactionReceipt({ hash: await admin.writeContract({ address: machine, abi: machineAbi, functionName: "withdrawInventory", args: [BigInt(id), 1, sink], chain: null }) });
    }
    track("withdrawInventory", rc);
    const after = await pub.readContract({ address: w.token, abi: erc20Abi, functionName: "balanceOf", args: [sink] });
    const sym = rewards.find((r) => r.token.toLowerCase() === w.token.toLowerCase()).symbol;
    const ok = rc.status === "success" && after - before === w.amountPerPull;
    if (!ok) log(`  ${sym}: withdraw status=${rc.status} gasUsed=${rc.gasUsed} received=${after - before} expected=${w.amountPerPull}`);
    outbound.push({ sym, ok });
  }
  const badOut = outbound.filter((o) => !o.ok);
  log(`outbound transfers exact for ${outbound.length - badOut.length}/${outbound.length} tokens${badOut.length ? ` — MISMATCH: ${badOut.map((o) => o.sym).join(", ")}` : ""}`);

  // --- live pulls ---------------------------------------------------------------------
  track("setPaidPullsEnabled", await pub.waitForTransactionReceipt({ hash: await admin.writeContract({ address: machine, abi: machineAbi, functionName: "setPaidPullsEnabled", args: [true], chain: null }) }));
  const player = createWalletClient({ account: PLAYER, transport: http(RPC) });
  const price = await pub.readContract({ address: machine, abi: machineAbi, functionName: "price" });
  const env = { REVEALER_RPC_URL: RPC, REVEALER_EXPECTED_CHAIN_ID: "99901", RANDOMNESS_ADDRESS: rng, CHAIN_FILE: ".secrets/rehearsal-chain.json", REVEALER_PRIVATE_KEY: revealerKey };
  const tally = { common: 0, rare: 0, legendary: 0 };
  const won = new Map();
  let made = 0;
  for (let i = 0; i < PULLS; i++) {
    if (!(await pub.readContract({ address: machine, abi: machineAbi, functionName: "isOpen" }))) {
      const tiers = await Promise.all([0n, 1n, 2n].map((t) => pub.readContract({ address: machine, abi: machineAbi, functionName: "tierCapsules", args: [t] })));
      log(`machine closed after ${made} pulls (tier capsules common/rare/legendary: ${tiers.join("/")}) — refill needed`);
      break;
    }
    made++;
    const seed = `0x${Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("hex")}`;
    const hash = await player.writeContract({ address: machine, abi: machineAbi, functionName: "pull", args: [seed], value: price, chain: null });
    track("pull", await pub.waitForTransactionReceipt({ hash }));
    const out = run("node", ["services/revealer/revealer.mjs", "--once"], env);
    const line = out.split("\n").find((l) => l.includes('"msg":"revealed"'));
    const tx = JSON.parse(line).tx;
    const rc = await pub.waitForTransactionReceipt({ hash: tx });
    track("reveal (settles)", rc);
  }
  const logs = await pub.getContractEvents({ address: machine, abi: machineAbi, eventName: "PullSettled", fromBlock: 0n });
  for (const l of logs) {
    tally[["common", "rare", "legendary"][l.args.rarity]]++;
    won.set(l.args.token, (won.get(l.args.token) ?? 0n) + l.args.amount);
  }
  log(`${logs.length}/${made} pulls settled · common ${tally.common} · rare ${tally.rare} · legendary ${tally.legendary}`);

  let claimsOk = 0;
  for (const [token, amount] of won) {
    const before = await pub.readContract({ address: token, abi: erc20Abi, functionName: "balanceOf", args: [PLAYER] });
    const est = await pub.estimateContractGas({ account: PLAYER, address: machine, abi: machineAbi, functionName: "claim", args: [token] });
    const hash = await player.writeContract({ address: machine, abi: machineAbi, functionName: "claim", args: [token], chain: null, gas: process.env.TIGHT_GAS ? est : (est * 3n) / 2n });
    const rc = await pub.waitForTransactionReceipt({ hash });
    track("claim", rc);
    const after = await pub.readContract({ address: token, abi: erc20Abi, functionName: "balanceOf", args: [PLAYER] });
    const sym = rewards.find((r) => r.token.toLowerCase() === token.toLowerCase())?.symbol;
    if (after - before === amount) claimsOk++;
    else log(`  claim ${sym}: status=${rc.status} est=${est} gasUsed=${rc.gasUsed} received=${after - before} expected=${amount}`);
  }
  log(`claims exact for ${claimsOk}/${won.size} tokens won`);

  const stats = await pub.readContract({ address: machine, abi: machineAbi, functionName: "stats" });
  const hype = (await (await fetch(`${API}/api/config`)).json()).quotes.find((q) => q.symbol === "HYPE")?.usd;

  console.log("\nGas and cost at the live base fee (" + formatUnits(baseFee, 9) + " gwei, HYPE ≈ $" + hype + "):");
  for (const [k, v] of Object.entries(gas)) {
    const cost = v.total * baseFee;
    console.log(`  ${k.padEnd(22)} ${String(v.n).padStart(3)} tx  ${String(v.total).padStart(10)} gas  ≈ ${formatEther(cost)} HYPE${hype ? ` ($${(Number(formatEther(cost)) * hype).toFixed(4)})` : ""}`);
  }
  console.log(`\nResult: requested ${stats[0]}, settled ${stats[1]}, active rewards ${stats[3]}, open ${await pub.readContract({ address: machine, abi: machineAbi, functionName: "isOpen" })}`);
  process.exitCode = badOut.length || claimsOk !== won.size || logs.length !== made ? 1 : 0;
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  cleanup();
}
