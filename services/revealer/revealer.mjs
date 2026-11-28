#!/usr/bin/env node
/**
 * Lychee reveal service — settles pulls by revealing the operator hash chain.
 *
 * Watches HashChainRandomness for unrevealed requests and calls `reveal(seed)` with the
 * next link of the pre-committed chain, oldest request first. It can only reveal the one
 * seed the chain allows; it cannot choose outcomes.
 *
 * Configuration (environment):
 *   REVEALER_RPC_URL            Elysium RPC that accepts writes (NOT the Montra RPC)
 *   REVEALER_EXPECTED_CHAIN_ID  refuse to run on any other chain (e.g. 99801, 99901, 31337)
 *   RANDOMNESS_ADDRESS          HashChainRandomness contract
 *   CHAIN_FILE                  JSON from scripts/hashchain.mjs ({ chain: [...] }) — keep offline/secret
 *   CHAIN_ROOT + CHAIN_LENGTH   …or the chain's secret root (chain[0]) and length; the chain is
 *                               rebuilt in memory (hosted keepers, where there is no file)
 *   REVEALER_KEYSTORE           path to an encrypted v3 keystore (preferred)…
 *   REVEALER_KEYSTORE_PASSWORD_FILE  …and a file holding its password
 *   REVEALER_KEYSTORE_JSON + REVEALER_KEYSTORE_PASSWORD  …or the keystore and password as values
 *   REVEALER_PRIVATE_KEY        …or a raw key injected by a secret manager (never commit)
 *   POLL_MS (default 2000), HEALTH_PORT (optional), MIN_BALANCE_WEI (default 0.01 HYPE)
 *
 * Flags: --once  reveal everything pending, then exit (cron / tests)
 *        --dry-run  report what would be revealed without sending
 *
 * The signer needs only OPERATOR_ROLE on HashChainRandomness — never machine admin.
 */
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { createPublicClient, createWalletClient, defineChain, formatEther, http, keccak256, parseAbi, parseEventLogs } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { decryptKeystore } from "./keystore.mjs";

const args = new Set(process.argv.slice(2));
const ONCE = args.has("--once");
const DRY = args.has("--dry-run");

const env = (k, d) => {
  const v = process.env[k];
  if (v === undefined || v === "") {
    if (d === undefined) throw new Error(`missing ${k}`);
    return d;
  }
  return v;
};

const log = (level, msg, extra = {}) => console.log(JSON.stringify({ t: new Date().toISOString(), level, msg, ...extra }, (_, v) => (typeof v === "bigint" ? v.toString() : v)));

const abi = parseAbi([
  "function head() view returns (bytes32)",
  "function nextIndex() view returns (uint256)",
  "function nextToReveal() view returns (uint256)",
  "function pendingRequests() view returns (uint256)",
  "function requests(uint256) view returns (uint256 pullId, bytes32 userSeed, uint64 requestedAt)",
  "function reveal(bytes32 seed)",
  "function hasRole(bytes32 role, address account) view returns (bool)",
  "function OPERATOR_ROLE() view returns (bytes32)",
  "event SeedRevealed(uint256 indexed index, uint256 indexed pullId, bytes32 seed, bytes32 randomness, bool delivered)",
]);

/** Load and integrity-check the hash chain; index i satisfies chain[i] = keccak(chain[i-1]). */
export function loadChain(path) {
  const data = JSON.parse(readFileSync(path, "utf8"));
  const chain = data.chain;
  if (!Array.isArray(chain) || chain.length < 2) throw new Error("chain file has no chain");
  for (let i = 1; i < chain.length; i++) if (keccak256(chain[i - 1]) !== chain[i]) throw new Error(`chain broken at ${i}`);
  return chain;
}

/** Rebuild the chain from its secret root: chain[0] = root, chain[i] = keccak(chain[i-1]). */
export function chainFromRoot(root, length) {
  if (!/^0x[0-9a-fA-F]{64}$/.test(root)) throw new Error("CHAIN_ROOT must be a 32-byte hex value");
  if (!Number.isInteger(length) || length < 1 || length > 1_000_000) throw new Error("CHAIN_LENGTH must be 1..1,000,000");
  const chain = [root.toLowerCase()];
  for (let i = 1; i <= length; i++) chain.push(keccak256(chain[i - 1]));
  return chain;
}

/** Given the current onchain head, the seed to reveal next and how many remain. */
export function nextSeed(chain, head) {
  const i = chain.findIndex((x) => x.toLowerCase() === head.toLowerCase());
  if (i < 0) throw new Error("onchain head is not in this chain file — wrong file or contract");
  if (i === 0) return { seed: null, remaining: 0 };
  return { seed: chain[i - 1], remaining: i };
}

function loadAccount() {
  if (process.env.REVEALER_KEYSTORE_JSON) {
    return privateKeyToAccount(decryptKeystore(process.env.REVEALER_KEYSTORE_JSON, env("REVEALER_KEYSTORE_PASSWORD")));
  }
  if (process.env.REVEALER_KEYSTORE) {
    const pw = readFileSync(env("REVEALER_KEYSTORE_PASSWORD_FILE"), "utf8").trim();
    return privateKeyToAccount(decryptKeystore(readFileSync(process.env.REVEALER_KEYSTORE, "utf8"), pw));
  }
  return privateKeyToAccount(env("REVEALER_PRIVATE_KEY"));
}

async function main() {
  const rpc = env("REVEALER_RPC_URL");
  const expected = Number(env("REVEALER_EXPECTED_CHAIN_ID"));
  const address = env("RANDOMNESS_ADDRESS");
  const chainRoot = process.env.CHAIN_ROOT;
  const chainFile = chainRoot ? null : env("CHAIN_FILE");
  const pollMs = Number(env("POLL_MS", "2000"));
  const minBalance = BigInt(env("MIN_BALANCE_WEI", String(10n ** 16n)));
  if (chainFile && !existsSync(chainFile)) throw new Error(`chain file not found: ${chainFile}`);

  const chainDef = defineChain({ id: expected, name: `chain-${expected}`, nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 }, rpcUrls: { default: { http: [rpc] } } });
  const pub = createPublicClient({ chain: chainDef, transport: http(rpc, { timeout: 15_000, retryCount: 3 }) });
  const actual = await pub.getChainId();
  if (actual !== expected) throw new Error(`RPC is on chain ${actual}, expected ${expected}`);

  const chain = chainRoot ? chainFromRoot(chainRoot, Number(env("CHAIN_LENGTH"))) : loadChain(chainFile);
  const account = DRY ? null : loadAccount();
  const wallet = account ? createWalletClient({ account, chain: chainDef, transport: http(rpc, { timeout: 30_000 }) }) : null;

  if (account) {
    const role = await pub.readContract({ address, abi, functionName: "OPERATOR_ROLE" });
    const ok = await pub.readContract({ address, abi, functionName: "hasRole", args: [role, account.address] });
    if (!ok) throw new Error(`${account.address} lacks OPERATOR_ROLE on ${address}`);
  }

  const state = { started: Date.now(), revealed: 0, lastReveal: null, lastError: null, pending: 0n, remaining: null, signer: account?.address ?? null };
  // Fail at startup (not on the first pull) if this chain isn't the one committed onchain.
  const committed = nextSeed(chain, await pub.readContract({ address, abi, functionName: "head" }));
  state.remaining = committed.remaining;
  log("info", "revealer started", { chainId: actual, randomness: address, signer: state.signer, chainLength: chain.length - 1, remaining: committed.remaining, once: ONCE, dryRun: DRY });

  if (process.env.HEALTH_PORT) {
    createServer((_, res) => {
      const healthy = !state.lastError && (state.remaining ?? 1) > 0;
      res.writeHead(healthy ? 200 : 503, { "content-type": "application/json" });
      res.end(JSON.stringify(state, (_, v) => (typeof v === "bigint" ? v.toString() : v)));
    }).listen(Number(process.env.HEALTH_PORT));
  }

  let stopping = false;
  for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => ((stopping = true), log("info", `received ${sig}, stopping after current step`)));

  while (!stopping) {
    try {
      const pending = await pub.readContract({ address, abi, functionName: "pendingRequests" });
      state.pending = pending;
      if (pending === 0n) {
        if (ONCE) break;
        await new Promise((r) => setTimeout(r, pollMs));
        continue;
      }
      const head = await pub.readContract({ address, abi, functionName: "head" });
      const { seed, remaining } = nextSeed(chain, head);
      state.remaining = remaining;
      if (!seed) throw new Error("hash chain exhausted — commit a new chain (requires no pending requests)");
      if (remaining < 100) log("warn", "hash chain running low", { remaining });

      const idx = await pub.readContract({ address, abi, functionName: "nextToReveal" });
      const req = await pub.readContract({ address, abi, functionName: "requests", args: [idx] });
      if (DRY) {
        log("info", "would reveal", { index: idx, pullId: req[0] });
        if (ONCE) break;
        await new Promise((r) => setTimeout(r, pollMs));
        continue;
      }

      const bal = await pub.getBalance({ address: account.address });
      if (bal < minBalance) log("warn", "revealer balance low", { balance: formatEther(bal) });

      const { request } = await pub.simulateContract({ account, address, abi, functionName: "reveal", args: [seed] });
      // 30% margin over the estimate; the contract itself refuses to starve the callback.
      const est = await pub.estimateContractGas({ account, address, abi, functionName: "reveal", args: [seed] });
      const hash = await wallet.writeContract({ ...request, gas: (est * 13n) / 10n });
      const receipt = await pub.waitForTransactionReceipt({ hash, timeout: 120_000 });
      if (receipt.status !== "success") throw new Error(`reveal reverted: ${hash}`);
      // delivered=false means the machine rejected the callback (e.g. the pull was already refunded).
      const ev = parseEventLogs({ abi, logs: receipt.logs, eventName: "SeedRevealed" })[0];
      const delivered = ev?.args.delivered ?? null;
      state.revealed++;
      state.lastReveal = { index: idx, pullId: req[0], tx: hash, delivered, at: Date.now() };
      state.lastError = null;
      log(delivered === false ? "warn" : "info", "revealed", { index: idx, pullId: req[0], tx: hash, delivered, remaining: remaining - 1 });
    } catch (e) {
      state.lastError = e.shortMessage ?? e.message;
      log("error", "reveal step failed", { error: state.lastError });
      if (ONCE) process.exitCode = 1;
      if (ONCE || /exhausted|not in this chain|lacks OPERATOR_ROLE/.test(state.lastError)) break;
      await new Promise((r) => setTimeout(r, Math.max(pollMs, 5000)));
    }
  }
  log("info", "revealer stopped", { revealed: state.revealed });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    log("fatal", e.message);
    process.exit(1);
  });
}
