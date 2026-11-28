/**
 * Rehearses the AUTOMATED launch on a local fork of Elysium mainnet — real Montra pools,
 * real router, nothing broadcast to the real network.
 *
 *   node scripts/fork-automation.mjs [--budget 0.45] [--pulls 40]
 *
 * deploy (ops wallet = reveal + restock key) → list top 15 (LIST_ONLY) → restock service buys
 * the initial inventory with --budget HYPE → paid pulls settle via the reveal service → restock
 * sweeps proceeds and tops up → report spend, inventory and the loop's economics.
 */
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { createPublicClient, createWalletClient, erc20Abi, formatEther, http, parseAbi, parseEther } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

const arg = (k, d) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d);
const BUDGET = arg("--budget", "0.45");
const PULLS = Number(arg("--pulls", "40"));
const FORK_RPC = process.env.ELYSIUM_FORK_RPC || "https://rpc.elysium.kinetiq.xyz";
const PORT = 8549;
const RPC = `http://127.0.0.1:${PORT}`;
const DEPLOYER = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266";
const PLAYER = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8";
const KNTQ = "0xe45a355d9e9cad2ad85f2d03e3ee3102a036acf0";
const POOL_MANAGER = "0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1"; // holds KNTQ for KNTQ-quoted pools
const log = (m) => console.log(`\x1b[2m[automation]\x1b[0m ${m}`);
const procs = [];
const cleanup = () => procs.forEach((p) => p.kill("SIGTERM"));

const run = (cmd, args, env = {}) => {
  const r = spawnSync(cmd, args, { encoding: "utf8", env: { ...process.env, ...env } });
  if (r.status !== 0) throw new Error(`${cmd} ${args.slice(0, 3).join(" ")} failed:\n${r.stdout.slice(-3000)}\n${r.stderr.slice(-2000)}`);
  return r.stdout;
};
const machineAbi = parseAbi([
  "function setPaidPullsEnabled(bool)",
  "function pull(bytes32) payable returns (uint256)",
  "function price() view returns (uint96)",
  "function proceeds() view returns (uint256)",
  "function tierCapsules(uint256) view returns (uint32)",
  "function isOpen() view returns (bool)",
  "function getRewards() view returns ((address token,uint8 rarity,bool active,uint32 capsules,uint128 amountPerPull)[])",
  "function stats() view returns (uint64,uint64,uint64,uint32,uint32)",
]);

try {
  procs.push(spawn("anvil", ["--fork-url", FORK_RPC, "--port", String(PORT), "--silent", "--compute-units-per-second", "60", "--retries", "12", "--fork-retry-backoff", "1500", "--timeout", "60000"], { stdio: "ignore" }));
  const pub = createPublicClient({ transport: http(RPC, { timeout: 120_000 }) });
  for (let i = 0; i < 120; i++) {
    try {
      await pub.getChainId();
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  if ((await pub.getChainId()) !== 99901) throw new Error("not an Elysium mainnet fork");
  log(`fork up at block ${await pub.getBlockNumber()}`);

  mkdirSync(".secrets", { recursive: true });
  writeFileSync(".secrets/automation-chain.json", run("node", ["scripts/hashchain.mjs", "400"]));
  const head = JSON.parse(readFileSync(".secrets/automation-chain.json", "utf8")).head;
  const opsKey = generatePrivateKey();
  const ops = privateKeyToAccount(opsKey).address;

  run("forge", ["script", "contracts/script/Deploy.s.sol", "--tc", "Deploy", "--rpc-url", RPC, "--broadcast", "--unlocked", "--sender", DEPLOYER, "--slow", "--gas-estimate-multiplier", "200"], {
    LYCHEE_ALLOW_MAINNET: "I_UNDERSTAND",
    CHAIN_HEAD: head,
    REVEALER_ADDRESS: ops,
    RESTOCKER_ADDRESS: ops,
  });
  const bc = JSON.parse(readFileSync("broadcast/Deploy.s.sol/99901/run-latest.json", "utf8"));
  const addr = (n) => bc.transactions.find((t) => t.transactionType === "CREATE" && t.contractName === n).contractAddress;
  const machine = addr("LycheeMachine");
  const rng = addr("HashChainRandomness");
  log(`deployed machine ${machine}`);

  run("forge", ["script", "contracts/script/FundRewards.s.sol", "--tc", "FundRewards", "--rpc-url", RPC, "--broadcast", "--unlocked", "--sender", DEPLOYER, "--slow", "--gas-estimate-multiplier", "200"], {
    LYCHEE_ALLOW_MAINNET: "I_UNDERSTAND",
    MACHINE: machine,
    LIST_ONLY: "true",
  });
  log(`listed ${(await pub.readContract({ address: machine, abi: machineAbi, functionName: "getRewards" })).length} rewards (no inventory yet)`);

  // ops wallet: the budget in HYPE, plus some KNTQ (fork only) for the two KNTQ-quoted tokens
  await pub.request({ method: "anvil_setBalance", params: [ops, `0x${parseEther(BUDGET).toString(16)}`] });
  await pub.request({ method: "anvil_impersonateAccount", params: [POOL_MANAGER] });
  await pub.request({ method: "anvil_setBalance", params: [POOL_MANAGER, `0x${parseEther("1").toString(16)}`] });
  await pub.waitForTransactionReceipt({ hash: await createWalletClient({ account: POOL_MANAGER, transport: http(RPC) }).writeContract({ address: KNTQ, abi: erc20Abi, functionName: "transfer", args: [ops, parseEther("100")], chain: null }) });
  await pub.request({ method: "anvil_stopImpersonatingAccount", params: [POOL_MANAGER] });

  const restockEnv = {
    RESTOCK_RPC_URL: RPC,
    RESTOCK_EXPECTED_CHAIN_ID: "99901",
    MACHINE_ADDRESS: machine,
    RESTOCK_PRIVATE_KEY: opsKey,
    RESTOCK_STATE_FILE: ".secrets/automation-ledger.json",
    MAX_SPEND_PER_RUN_HYPE: BUDGET,
    MAX_SPEND_PER_DAY_HYPE: "5",
  };
  rmSync(".secrets/automation-ledger.json", { force: true });
  const restock = (label) => {
    const out = run("node", ["services/restock/restock.mjs", "--once"], restockEnv);
    const line = out.split("\n").filter((l) => l.includes('"restock run"')).pop();
    if (!line) throw new Error(`no restock summary:\n${out.slice(-3000)}`);
    const s = JSON.parse(line);
    log(`${label}: bought ${s.bought.length}, deposited ${s.deposited.reduce((a, d) => a + d.capsules, 0)} capsules, swept ${s.swept} HYPE, wallet ${Number(s.walletHype).toFixed(4)} HYPE`);
    for (const k of s.skipped) log(`   skipped ${k.sym}: ${k.why}`);
    return s;
  };

  const hypeBefore = await pub.getBalance({ address: ops });
  restock("initial restock");
  const hypeAfterInitial = await pub.getBalance({ address: ops });
  const tiers = async () => (await Promise.all([0n, 1n, 2n].map((t) => pub.readContract({ address: machine, abi: machineAbi, functionName: "tierCapsules", args: [t] })))).join("/");
  log(`initial inventory cost ${formatEther(hypeBefore - hypeAfterInitial)} HYPE · tiers common/rare/legendary ${await tiers()}`);

  // open and play
  await pub.waitForTransactionReceipt({ hash: await createWalletClient({ account: DEPLOYER, transport: http(RPC) }).writeContract({ address: machine, abi: machineAbi, functionName: "setPaidPullsEnabled", args: [true], chain: null }) });
  const player = createWalletClient({ account: PLAYER, transport: http(RPC) });
  const price = await pub.readContract({ address: machine, abi: machineAbi, functionName: "price" });
  const revealEnv = { REVEALER_RPC_URL: RPC, REVEALER_EXPECTED_CHAIN_ID: "99901", RANDOMNESS_ADDRESS: rng, CHAIN_FILE: ".secrets/automation-chain.json", REVEALER_PRIVATE_KEY: opsKey };
  let made = 0;
  for (let round = 0; round < 3 && made < PULLS; round++) {
    while (made < PULLS && (await pub.readContract({ address: machine, abi: machineAbi, functionName: "isOpen" }))) {
      await pub.waitForTransactionReceipt({ hash: await player.writeContract({ address: machine, abi: machineAbi, functionName: "pull", args: [`0x${Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("hex")}`], value: price, chain: null }) });
      run("node", ["services/revealer/revealer.mjs", "--once"], revealEnv);
      made++;
    }
    log(`after ${made} pulls: tiers ${await tiers()} · proceeds ${formatEther(await pub.readContract({ address: machine, abi: machineAbi, functionName: "proceeds" }))} HYPE`);
    if (made >= PULLS) break;
    restock(`restock round ${round + 1}`);
  }
  restock("final restock");

  const stats = await pub.readContract({ address: machine, abi: machineAbi, functionName: "stats" });
  const hypeEnd = await pub.getBalance({ address: ops });
  const revenue = price * BigInt(made);
  console.log("\nSummary");
  console.log(`  pulls settled            ${stats[1]} / ${made}`);
  console.log(`  player payments          ${formatEther(revenue)} HYPE`);
  console.log(`  ops wallet               ${formatEther(hypeBefore)} → ${formatEther(hypeEnd)} HYPE (includes initial inventory, all restocks, reveal + restock gas)`);
  console.log(`  initial inventory        ${formatEther(hypeBefore - hypeAfterInitial)} HYPE`);
  console.log(`  net after play+restock   ${formatEther(hypeEnd - hypeAfterInitial)} HYPE over ${made} pulls (${(Number(formatEther(hypeEnd - hypeAfterInitial)) / made).toFixed(6)} per pull)`);
  console.log(`  machine open             ${await pub.readContract({ address: machine, abi: machineAbi, functionName: "isOpen" })} · tiers ${await tiers()}`);
  process.exitCode = stats[1] === BigInt(made) ? 0 : 1;
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  cleanup();
}
