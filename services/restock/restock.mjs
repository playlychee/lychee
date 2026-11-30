#!/usr/bin/env node
/**
 * Lychee auto-restock service.
 *
 * Keeps every listed reward topped up to its tier's target, paid for with pull proceeds and
 * the ops wallet's own HYPE, through Montra's LaunchRouter (one exact-input swap per token).
 *
 * Each run:
 *   1. sweep settled-pull proceeds from the machine to this wallet (the fixed treasury)
 *   2. for every reward below its tier target, buy the missing tokens:
 *        quote → price-sanity check vs Montra's API → swap with a minimum output
 *   3. deposit whole capsules with addInventory (exact-amount check onchain)
 *
 * Guard rails (all configurable, all enforced before any swap):
 *   - never spends below RESERVE_HYPE (gas money for reveals and restocks)
 *   - MAX_SPEND_PER_RUN_HYPE and MAX_SPEND_PER_DAY_HYPE (persisted across restarts)
 *   - SLIPPAGE_BPS minimum-output protection on every swap
 *   - skips a token whose quote is > MAX_PREMIUM_BPS above Montra's listed price
 *     (protects against thin or manipulated pools)
 *   - only buys tokens already listed in the machine — it can't add new ones
 *   - the key holds RESTOCKER_ROLE: it cannot withdraw inventory, change odds or move escrow
 *
 * KNTQ-quoted tokens (MONTRA, BLOB, Melyon) need KNTQ in this wallet — there is no HYPE→KNTQ
 * pool on Elysium. Without KNTQ they are skipped and reported.
 *
 * Tokens that aren't Montra launches (Melyon) are bought only through the pool allowlisted for
 * them in pools.mjs, via the same LaunchRouter.
 *
 * Flags: --once (one run, then exit) · --dry-run (quote and plan, send nothing)
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createPublicClient, createWalletClient, defineChain, erc20Abi, formatEther, formatUnits, http, parseEther, stringToHex, zeroAddress } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { decryptKeystore } from "../revealer/keystore.mjs";
import { extraPool } from "./pools.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const abi = (n) => JSON.parse(readFileSync(join(here, "abis", `${n}.json`), "utf8"));
const routerAbi = abi("LaunchRouter");
const lensAbi = abi("LaunchLens");
const registryAbi = abi("LaunchpadRegistry");
const machineAbi = [
  { type: "function", name: "getRewards", stateMutability: "view", inputs: [], outputs: [{ type: "tuple[]", components: [{ name: "token", type: "address" }, { name: "rarity", type: "uint8" }, { name: "active", type: "bool" }, { name: "capsules", type: "uint32" }, { name: "amountPerPull", type: "uint128" }] }] },
  { type: "function", name: "proceeds", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "treasury", stateMutability: "view", inputs: [], outputs: [{ type: "address" }] },
  { type: "function", name: "sweepProceeds", stateMutability: "nonpayable", inputs: [{ name: "amount", type: "uint256" }], outputs: [] },
  { type: "function", name: "addInventory", stateMutability: "nonpayable", inputs: [{ name: "rewardId", type: "uint256" }, { name: "capsules", type: "uint32" }], outputs: [] },
  { type: "function", name: "hasRole", stateMutability: "view", inputs: [{ type: "bytes32" }, { type: "address" }], outputs: [{ type: "bool" }] },
  { type: "function", name: "RESTOCKER_ROLE", stateMutability: "view", inputs: [], outputs: [{ type: "bytes32" }] },
];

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
const TIERS = ["common", "rare", "legendary"];
const MONTRA_REGISTRY = "0xF1E2FA75422F889e565F3142bdbf60B28dce2aa7";

function loadAccount() {
  if (process.env.RESTOCK_KEYSTORE_JSON) {
    return privateKeyToAccount(decryptKeystore(process.env.RESTOCK_KEYSTORE_JSON, env("RESTOCK_KEYSTORE_PASSWORD")));
  }
  if (process.env.RESTOCK_KEYSTORE) {
    const pw = readFileSync(env("RESTOCK_KEYSTORE_PASSWORD_FILE"), "utf8").trim();
    return privateKeyToAccount(decryptKeystore(readFileSync(process.env.RESTOCK_KEYSTORE, "utf8"), pw));
  }
  return privateKeyToAccount(env("RESTOCK_PRIVATE_KEY"));
}

/** Daily spend ledger, persisted so a restart can't reset the cap. */
function ledger(path) {
  const today = new Date().toISOString().slice(0, 10);
  let s = { day: today, spentWei: "0" };
  try {
    s = JSON.parse(readFileSync(path, "utf8"));
  } catch {}
  if (s.day !== today) s = { day: today, spentWei: "0" };
  return {
    spent: () => BigInt(s.spentWei),
    add(w) {
      s.spentWei = (BigInt(s.spentWei) + w).toString();
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, JSON.stringify(s));
    },
  };
}

export async function runOnce(ctx) {
  const { pub, wallet, me, machine, cfg, book, lens, router, apiPrices } = ctx;
  const gasPad = (g) => (g * 13n) / 10n;
  const send = async (req, label) => {
    const gas = gasPad(await pub.estimateContractGas({ ...req, account: me }));
    const hash = await wallet.writeContract({ ...req, gas });
    const rc = await pub.waitForTransactionReceipt({ hash, timeout: 120_000 });
    if (rc.status !== "success") {
      // Re-simulate at the new state to surface the reason (a revert costs only gas).
      const why = await pub
        .simulateContract({ ...req, account: me })
        .then(() => "simulation now succeeds — transient (RPC or state race)")
        .catch((e) => e.shortMessage ?? e.message);
      throw new Error(`${label} reverted (${why}): ${hash}`);
    }
    return hash;
  };
  const summary = { swept: 0n, bought: [], deposited: [], skipped: [] };

  // 1. proceeds → this wallet
  const [proceeds, treasury] = await Promise.all([
    pub.readContract({ address: machine, abi: machineAbi, functionName: "proceeds" }),
    pub.readContract({ address: machine, abi: machineAbi, functionName: "treasury" }),
  ]);
  if (proceeds > 0n && treasury.toLowerCase() === me.toLowerCase() && !DRY) {
    await send({ address: machine, abi: machineAbi, functionName: "sweepProceeds", args: [proceeds] }, "sweep");
    summary.swept = proceeds;
  }

  // 2. what is missing
  const rewards = await pub.readContract({ address: machine, abi: machineAbi, functionName: "getRewards" });
  let budget = (await pub.getBalance({ address: me })) - cfg.reserve;
  const runCap = cfg.maxPerRun;
  const dayLeft = cfg.maxPerDay - book.spent();
  let spendable = [budget, runCap, dayLeft].reduce((a, b) => (a < b ? a : b));
  if (spendable < 0n) spendable = 0n;

  for (const [id, w] of rewards.entries()) {
    try {
      await restockOne(id, w);
    } catch (e) {
      summary.skipped.push({ sym: w.token, why: `error: ${(e.shortMessage ?? e.message).split("\n")[0]}` });
    }
  }
  return summary;

  async function restockOne(id, w) {
    if (!w.active) return;
    const tier = TIERS[w.rarity];
    const target = cfg.targets[tier];
    const deficit = target - Number(w.capsules);
    if (deficit <= 0) return;
    const sym = await pub.readContract({ address: w.token, abi: erc20Abi, functionName: "symbol" }).catch(() => w.token);
    const need = w.amountPerPull * BigInt(deficit);
    let have = await pub.readContract({ address: w.token, abi: erc20Abi, functionName: "balanceOf", args: [me] });

    if (have < need) {
      // Montra launches: pool from LaunchLens, hook checked against the Montra registry.
      // Anything else: only an explicitly allowlisted pool (pools.mjs).
      let key, zeroForOne, quoteToken;
      const extra = extraPool(w.token);
      if (extra) {
        ({ key, zeroForOne, quoteToken } = extra);
      } else {
        const view = await pub.readContract({ address: lens, abi: lensAbi, functionName: "tokenView", args: [w.token] });
        const known = await pub.readContract({ address: MONTRA_REGISTRY, abi: registryAbi, functionName: "isKnownHook", args: [view.key.hooks] });
        if (!known) {
          summary.skipped.push({ sym, why: "pool hook not recognised by Montra registry" });
          return;
        }
        key = view.key;
        zeroForOne = view.config.quoteIsCurrency0; // buying the token spends the quote
        quoteToken = zeroForOne ? view.key.currency0 : view.key.currency1;
      }
      const native = quoteToken === zeroAddress;
      const missing = need - have;

      // size the input: probe, scale, re-quote (the quote is exactly what the swap pays)
      const quote = async (amountIn) => (await pub.simulateContract({ address: router, abi: routerAbi, functionName: "quoteExactIn", args: [key, zeroForOne, amountIn], account: me })).result;
      const probe = native ? parseEther("0.001") : 10n ** 16n;
      const out0 = await quote(probe);
      if (out0 === 0n) {
        summary.skipped.push({ sym, why: "pool returned no output" });
        return;
      }
      let amountIn = (probe * missing * 1030n) / (out0 * 1000n) + 1n;
      let out = await quote(amountIn);
      for (let k = 0; k < 3 && out < missing; k++) {
        amountIn = (amountIn * missing * 1020n) / (out * 1000n) + 1n;
        out = await quote(amountIn);
      }
      if (out < missing) {
        summary.skipped.push({ sym, why: "could not size the swap" });
        return;
      }

      if (native) {
        // price sanity vs Montra's listed price
        const px = apiPrices.get(w.token.toLowerCase());
        if (px && cfg.hypeUsd) {
          const fair = (Number(formatUnits(missing, 18)) * px) / cfg.hypeUsd;
          const paying = Number(formatEther(amountIn));
          if (paying > fair * (1 + cfg.maxPremiumBps / 10_000)) {
            summary.skipped.push({ sym, why: `quote ${paying.toFixed(6)} HYPE is above ${(fair * (1 + cfg.maxPremiumBps / 10_000)).toFixed(6)} (listed price + premium)` });
            return;
          }
        }
        if (amountIn > spendable) {
          summary.skipped.push({ sym, why: `budget: needs ${formatEther(amountIn)} HYPE, ${formatEther(spendable)} available this run` });
          return;
        }
      } else {
        const bal = await pub.readContract({ address: quoteToken, abi: erc20Abi, functionName: "balanceOf", args: [me] });
        if (bal < amountIn) {
          summary.skipped.push({ sym, why: `needs ${formatUnits(amountIn, 18)} of quote ${quoteToken} (KNTQ) in the wallet` });
          return;
        }
      }

      const minOut = (out * BigInt(10_000 - cfg.slippageBps)) / 10_000n;
      if (DRY) {
        summary.bought.push({ sym, dryRun: true, amountIn: native ? `${formatEther(amountIn)} HYPE` : `${formatUnits(amountIn, 18)} KNTQ`, expected: formatUnits(out, 18) });
        return;
      }
      if (!native) {
        await send({ address: quoteToken, abi: erc20Abi, functionName: "approve", args: [router, amountIn] }, `${sym} quote approve`);
      }
      const tx = await send(
        {
          address: router,
          abi: routerAbi,
          functionName: "swapExactIn",
          args: [{ key, zeroForOne, amountIn, minAmountOut: minOut, recipient: me, deadline: BigInt(Math.floor(Date.now() / 1000) + 300) }],
          value: native ? amountIn : 0n,
        },
        `${sym} swap`,
      );
      if (native) {
        spendable -= amountIn;
        book.add(amountIn);
      }
      have = await pub.readContract({ address: w.token, abi: erc20Abi, functionName: "balanceOf", args: [me] });
      summary.bought.push({ sym, amountIn: native ? `${formatEther(amountIn)} HYPE` : `${formatUnits(amountIn, 18)} KNTQ`, received: formatUnits(have, 18), tx });
    }

    // 3. deposit whole capsules
    const capsules = Number(have / w.amountPerPull) > deficit ? deficit : Number(have / w.amountPerPull);
    if (capsules > 0 && !DRY) {
      const amt = w.amountPerPull * BigInt(capsules);
      await send({ address: w.token, abi: erc20Abi, functionName: "approve", args: [machine, amt] }, `${sym} approve`);
      const tx = await send({ address: machine, abi: machineAbi, functionName: "addInventory", args: [BigInt(id), capsules] }, `${sym} addInventory`);
      summary.deposited.push({ sym, capsules, tx });
    }
  }
}

async function main() {
  const rpc = env("RESTOCK_RPC_URL");
  const expected = Number(env("RESTOCK_EXPECTED_CHAIN_ID", "99901"));
  const machine = env("MACHINE_ADDRESS");
  const api = env("MARKET_DATA_API_URL", "https://api.montramarkets.xyz");
  const [l, r, c] = env("TARGET_CAPSULES", "1,2,3").split(",").map(Number); // legendary,rare,common
  const cfg = {
    targets: { legendary: l, rare: r, common: c },
    reserve: parseEther(env("RESERVE_HYPE", "0.05")),
    maxPerRun: parseEther(env("MAX_SPEND_PER_RUN_HYPE", "0.15")),
    maxPerDay: parseEther(env("MAX_SPEND_PER_DAY_HYPE", "0.5")),
    slippageBps: Number(env("SLIPPAGE_BPS", "300")),
    maxPremiumBps: Number(env("MAX_PREMIUM_BPS", "1500")),
    hypeUsd: null,
  };
  const intervalMs = Number(env("INTERVAL_MS", "600000"));
  const stateFile = env("RESTOCK_STATE_FILE", `${process.env.HOME}/.lychee/restock-ledger.json`);

  const chain = defineChain({ id: expected, name: `chain-${expected}`, nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 }, rpcUrls: { default: { http: [rpc] } } });
  const pub = createPublicClient({ chain, transport: http(rpc, { timeout: 30_000, retryCount: 3 }) });
  const id = await pub.getChainId();
  if (id !== expected) throw new Error(`RPC is on chain ${id}, expected ${expected}`);

  const account = DRY && process.env.RESTOCK_ADDRESS ? null : loadAccount();
  const me = account?.address ?? env("RESTOCK_ADDRESS");
  const wallet = account ? createWalletClient({ account, chain, transport: http(rpc, { timeout: 60_000 }) }) : null;
  if (account) {
    const role = await pub.readContract({ address: machine, abi: machineAbi, functionName: "RESTOCKER_ROLE" });
    if (!(await pub.readContract({ address: machine, abi: machineAbi, functionName: "hasRole", args: [role, me] }))) throw new Error(`${me} lacks RESTOCKER_ROLE on ${machine}`);
  }
  const lens = await pub.readContract({ address: MONTRA_REGISTRY, abi: registryAbi, functionName: "get", args: [stringToHex("lens", { size: 32 })] });
  const router = await pub.readContract({ address: MONTRA_REGISTRY, abi: registryAbi, functionName: "get", args: [stringToHex("router", { size: 32 })] });
  const book = ledger(stateFile);
  log("info", "restock started", { chainId: id, machine, wallet: me, router, targets: cfg.targets, reserve: formatEther(cfg.reserve), maxPerRun: formatEther(cfg.maxPerRun), maxPerDay: formatEther(cfg.maxPerDay), slippageBps: cfg.slippageBps, dryRun: DRY });

  let stopping = false;
  for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => (stopping = true));
  while (!stopping) {
    try {
      const apiPrices = new Map();
      try {
        const list = await (await fetch(`${api}/api/tokens?sort=mcap&limit=100`, { signal: AbortSignal.timeout(10_000) })).json();
        for (const t of list.tokens) apiPrices.set(t.address.toLowerCase(), t.priceUsd);
        const conf = await (await fetch(`${api}/api/config`, { signal: AbortSignal.timeout(10_000) })).json();
        cfg.hypeUsd = conf.quotes.find((q) => q.symbol === "HYPE")?.usd ?? null;
      } catch {
        log("warn", "market data unavailable — price sanity check cannot run, skipping buys this round");
        cfg.hypeUsd = null;
      }
      if (cfg.hypeUsd) {
        const summary = await runOnce({ pub, wallet, me, machine, cfg, book, lens, router, apiPrices });
        const bal = await pub.getBalance({ address: me });
        log(summary.skipped.length ? "warn" : "info", "restock run", { ...summary, swept: formatEther(summary.swept), walletHype: formatEther(bal), spentToday: formatEther(book.spent()) });
      }
    } catch (e) {
      log("error", "restock run failed", { error: e.shortMessage ?? e.message });
      if (ONCE) process.exitCode = 1;
    }
    if (ONCE) break;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    log("fatal", e.message);
    process.exit(1);
  });
}
