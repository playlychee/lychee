/**
 * Full local stack for the paid-pull flow:
 *   anvil → Deploy.s.sol (mock tokens, 5-min timeout, dedicated revealer) → enable paid pulls
 *   → isolated production build of the app pointed at anvil → Playwright (tests/e2e-onchain)
 *
 *   pnpm test:onchain            (PW_CHANNEL=chrome if Playwright's own browsers are missing)
 *   pnpm test:onchain --keep     leave anvil + app running afterwards for manual testing
 *
 * Nothing here touches a public network.
 */
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createPublicClient, createWalletClient, http, parseAbi, parseEther } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

const ANVIL_PORT = 8546;
const APP_PORT = 3400;
const RPC = `http://127.0.0.1:${ANVIL_PORT}`;
const ADMIN = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266"; // anvil account #0 (unlocked)
const PLAYER = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8"; // anvil account #1 (unlocked)
const keep = process.argv.includes("--keep");
const procs = [];

const log = (m) => console.log(`\x1b[2m[onchain-e2e]\x1b[0m ${m}`);
const run = (cmd, args, env = {}) => {
  const r = spawnSync(cmd, args, { stdio: "inherit", env: { ...process.env, ...env } });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")} failed`);
};
const bg = (cmd, args, env = {}) => {
  const p = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...env } });
  p.stderr.on("data", (d) => process.env.E2E_VERBOSE && process.stderr.write(d));
  procs.push(p);
  return p;
};
const waitFor = async (fn, label, ms = 120_000) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    try {
      if (await fn()) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`timed out waiting for ${label}`);
};
const cleanup = () => procs.forEach((p) => p.kill("SIGTERM"));
process.on("exit", () => !keep && cleanup());
process.on("SIGINT", () => process.exit(130));

try {
  log("starting anvil");
  bg("anvil", ["--port", String(ANVIL_PORT), "--silent"]);
  const pub = createPublicClient({ transport: http(RPC) });
  await waitFor(() => pub.getChainId(), "anvil");

  const revealerKey = generatePrivateKey();
  const revealer = privateKeyToAccount(revealerKey);
  log("deploying contracts");
  run("forge", ["script", "contracts/script/Deploy.s.sol", "--tc", "Deploy", "--rpc-url", RPC, "--broadcast", "--unlocked", "--sender", ADMIN, "--silent"], {
    SETTLEMENT_TIMEOUT: "300",
    REVEALER_ADDRESS: revealer.address,
  });
  const broadcast = JSON.parse(readFileSync("broadcast/Deploy.s.sol/31337/run-latest.json", "utf8"));
  const addr = (name) => broadcast.transactions.find((t) => t.transactionType === "CREATE" && t.contractName === name)?.contractAddress;
  const machine = addr("LycheeMachine");
  const randomness = addr("HashChainRandomness");
  if (!machine || !randomness) throw new Error("could not find deployed addresses");
  log(`machine ${machine} · randomness ${randomness} · revealer ${revealer.address}`);

  const admin = createWalletClient({ account: ADMIN, transport: http(RPC) });
  const machineAbi = parseAbi(["function setPaidPullsEnabled(bool)"]);
  await pub.waitForTransactionReceipt({ hash: await admin.writeContract({ address: machine, abi: machineAbi, functionName: "setPaidPullsEnabled", args: [true], chain: null }) });
  await pub.request({ method: "anvil_setBalance", params: [revealer.address, `0x${parseEther("10").toString(16)}`] });

  mkdirSync(".secrets", { recursive: true });
  const chainFile = ".secrets/local-e2e-chain.json";
  writeFileSync(chainFile, spawnSync("node", ["scripts/hashchain.mjs", "--local"], { encoding: "utf8" }).stdout);

  const appEnv = {
    NEXT_DIST_DIR: ".next-e2e",
    NEXT_PUBLIC_NETWORK: "local",
    NEXT_PUBLIC_ELYSIUM_RPC_URL: RPC,
    ELYSIUM_RPC_URL_SERVER: RPC,
    NEXT_PUBLIC_APP_MODE: "testnet",
    NEXT_PUBLIC_MACHINE_ADDRESS: machine,
    NEXT_PUBLIC_MACHINE_DEPLOY_BLOCK: "0",
    NEXT_PUBLIC_PAID_PULLS_ENABLED: "true",
    NEXT_PUBLIC_APP_URL: `http://localhost:${APP_PORT}`,
  };
  log("building isolated app (.next-e2e)");
  run("pnpm", ["exec", "next", "build"], appEnv);
  log(`starting app on :${APP_PORT}`);
  bg("pnpm", ["exec", "next", "start", "--port", String(APP_PORT)], appEnv);
  await waitFor(async () => (await fetch(`http://localhost:${APP_PORT}/api/network`)).ok, "app");

  log("running Playwright");
  const res = spawnSync("pnpm", ["exec", "playwright", "test", "-c", "playwright.onchain.config.ts"], {
    stdio: "inherit",
    env: {
      ...process.env,
      E2E_BASE_URL: `http://localhost:${APP_PORT}`,
      E2E_ANVIL_RPC: RPC,
      E2E_ACCOUNT: PLAYER,
      E2E_MACHINE: machine,
      REVEALER_RPC_URL: RPC,
      REVEALER_EXPECTED_CHAIN_ID: "31337",
      RANDOMNESS_ADDRESS: randomness,
      CHAIN_FILE: chainFile,
      REVEALER_PRIVATE_KEY: revealerKey,
    },
  });
  if (keep) {
    log(`--keep: app http://localhost:${APP_PORT}, anvil ${RPC}. Ctrl-C to stop.`);
    await new Promise(() => {});
  }
  process.exitCode = res.status ?? 1;
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  // Child processes hold pipes open; stop them explicitly so Node can exit.
  if (!keep) cleanup();
}
