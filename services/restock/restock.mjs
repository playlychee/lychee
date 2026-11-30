#!/usr/bin/env node
/**
 * Lychee auto-restock service.
 *
 * Keeps every listed reward topped up to its tier's target, paid for with what players spend
 * on pulls, plus at most SUBSIDY_HYPE of the operator's own money, through Montra's
 * LaunchRouter.
 *
 * Each run:
 *   1. sweep settled-pull proceeds from the machine to this wallet (the fixed treasury); every
 *      swept wei is added to the restock credit
 *   2. for every reward below its tier target — first any tier that has run out (it closes the
 *      machine, so nothing is earned until it's refilled), cheapest capsule first; then
 *      commons, rares, legendaries —
 *      buy the missing tokens: quote → checks → swap with a minimum output. Tokens quoted in
 *      KNTQ are bought HYPE → WHYPE → KNTQ → token.
 *   3. deposit whole capsules with addInventory (exact-amount check onchain)
 *
 * Guard rails (all configurable, all enforced before any swap):
 *   - credit: spends only what players paid (swept proceeds) plus SUBSIDY_HYPE, the operator's
 *     budget. Persisted across restarts; raising SUBSIDY_HYPE adds the difference.
 *   - never spends below RESERVE_HYPE (gas money for reveals and restocks)
 *   - MAX_SPEND_PER_RUN_HYPE and MAX_SPEND_PER_DAY_HYPE (persisted across restarts)
 *   - SLIPPAGE_BPS minimum-output protection on every swap
 *   - reference price (Montra API, else Dexscreener; prices.mjs): no price → no buy; a quote
 *     more than MAX_PREMIUM_BPS above it → no buy (thin or manipulated pools)
 *   - capsule value: a capsule whose tokens are now worth more than MAX_CAPSULE_COST_X × its
 *     tier's value is not bought (the token pumped; the listing needs resizing). Tier values
 *     are TIER_VALUE_PULLS × the pull price.
 *   - only buys tokens already listed in the machine — it can't add new ones
 *   - non-Montra pools and the KNTQ route are explicit allowlists (pools.mjs)
 *   - the key holds RESTOCKER_ROLE: it cannot withdraw inventory, change odds or move escrow
 *
 * Flags: --once (one run, then exit) · --dry-run (quote and plan, send nothing)
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createPublicClient, createWalletClient, defineChain, erc20Abi, formatEther, formatUnits, http, parseEther, stringToHex, zeroAddress } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { decryptKeystore } from "../revealer/keystore.mjs";
import { KNTQ, WHYPE, extraPool, quoteRoute } from "./pools.mjs";
import { referencePrices } from "./prices.mjs";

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
  { type: "function", name: "price", stateMutability: "view", inputs: [], outputs: [{ type: "uint96" }] },
  { type: "function", name: "tierCapsules", stateMutability: "view", inputs: [{ type: "uint256" }], outputs: [{ type: "uint32" }] },
  { type: "function", name: "stats", stateMutability: "view", inputs: [], outputs: [{ type: "uint64" }, { type: "uint64" }, { type: "uint64" }, { type: "uint32" }, { type: "uint32" }] },
];
const wethAbi = [{ type: "function", name: "deposit", stateMutability: "payable", inputs: [], outputs: [] }];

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

/**
 * Spend ledger, persisted so a restart can't reset it.
 *   spentWei  — HYPE spent today (MAX_SPEND_PER_DAY_HYPE)
 *   creditWei — what may still be spent: SUBSIDY_HYPE + swept proceeds − everything spent
 */
export function ledger(path, subsidyWei = 0n) {
  const today = new Date().toISOString().slice(0, 10);
  let s = {};
  try {
    s = JSON.parse(readFileSync(path, "utf8"));
  } catch {}
  if (s.day !== today) Object.assign(s, { day: today, spentWei: "0" });
  if (s.creditWei === undefined) Object.assign(s, { creditWei: "0", subsidyWei: "0", earnedWei: "0", totalSpentWei: "0" });
  const save = () => {
    if (DRY) return;
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify(s));
  };
  const bump = (k, w) => (s[k] = (BigInt(s[k]) + w).toString());
  const delta = subsidyWei - BigInt(s.subsidyWei);
  if (delta !== 0n) {
    bump("creditWei", delta);
    s.subsidyWei = subsidyWei.toString();
  }
  save();
  return {
    spent: () => BigInt(s.spentWei),
    credit: () => BigInt(s.creditWei),
    add(w) {
      bump("spentWei", w);
      bump("totalSpentWei", w);
      bump("creditWei", -w);
      save();
    },
    earn(w) {
      bump("earnedWei", w);
      bump("creditWei", w);
      save();
    },
    view: () => ({ credit: formatEther(BigInt(s.creditWei)), subsidy: formatEther(BigInt(s.subsidyWei)), earned: formatEther(BigInt(s.earnedWei)), spentTotal: formatEther(BigInt(s.totalSpentWei)), spentToday: formatEther(BigInt(s.spentWei)) }),
  };
}

const min = (...xs) => xs.reduce((a, b) => (a < b ? a : b));

export async function runOnce(ctx) {
  const { pub, wallet, me, machine, cfg, book, lens, router } = ctx;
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
  const summary = { swept: 0n, bought: [], deposited: [], skipped: [], resize: [] };

  // 1. proceeds → this wallet → credit
  const [proceeds, treasury, pullPrice] = await Promise.all([
    pub.readContract({ address: machine, abi: machineAbi, functionName: "proceeds" }),
    pub.readContract({ address: machine, abi: machineAbi, functionName: "treasury" }),
    pub.readContract({ address: machine, abi: machineAbi, functionName: "price" }),
  ]);
  if (proceeds > 0n && treasury.toLowerCase() === me.toLowerCase() && !DRY) {
    await send({ address: machine, abi: machineAbi, functionName: "sweepProceeds", args: [proceeds] }, "sweep");
    book.earn(proceeds);
    summary.swept = proceeds;
  }

  // 2. what is missing, and what may be spent
  const rewards = await pub.readContract({ address: machine, abi: machineAbi, functionName: "getRewards" });
  const ref = ctx.ref ?? (await referencePrices(ctx.api, [...new Set([...rewards.map((r) => r.token), KNTQ])]));
  summary.prices = ref.sources;
  let spendable = min((await pub.getBalance({ address: me })) - cfg.reserve, cfg.maxPerRun, cfg.maxPerDay - book.spent(), book.credit());
  if (spendable < 0n) spendable = 0n;
  const pullHype = Number(formatEther(pullPrice));

  // A tier with no free capsule closes the machine (pull() needs every tier stocked), and a
  // closed machine earns nothing. So refill closed tiers first, cheapest capsule first, and
  // don't spend on other tiers until they're open again.
  const [tierLeft, stats] = await Promise.all([
    Promise.all([0n, 1n, 2n].map((t) => pub.readContract({ address: machine, abi: machineAbi, functionName: "tierCapsules", args: [t] }))),
    pub.readContract({ address: machine, abi: machineAbi, functionName: "stats" }),
  ]);
  const closed = new Set([0, 1, 2].filter((t) => tierLeft[t] <= stats[4]));
  summary.closedTiers = [...closed].map((t) => TIERS[t]);
  const decimalsOf = new Map(await Promise.all(rewards.map(async (r) => [r.token.toLowerCase(), await pub.readContract({ address: r.token, abi: erc20Abi, functionName: "decimals" }).catch(() => 18)])));
  const capsuleUsd = (w) => (ref.prices.get(w.token.toLowerCase()) ?? Infinity) * Number(formatUnits(w.amountPerPull, decimalsOf.get(w.token.toLowerCase())));
  const order = [...rewards.entries()].sort((a, b) => {
    const ca = closed.has(a[1].rarity) ? 0 : 1;
    const cb = closed.has(b[1].rarity) ? 0 : 1;
    if (ca !== cb) return ca - cb;
    if (ca === 0 && a[1].rarity === b[1].rarity) return capsuleUsd(a[1]) - capsuleUsd(b[1]);
    return a[1].rarity - b[1].rarity || a[0] - b[0];
  });
  const isClosed = (rarity) => closed.has(Number(rarity));
  for (const [id, w] of order) {
    try {
      await restockOne(id, w);
    } catch (e) {
      summary.skipped.push({ sym: w.token, why: `error: ${(e.shortMessage ?? e.message).split("\n")[0]}` });
    }
  }
  return summary;

  /** Size an exact-input swap so it returns at least `want`: probe, scale, re-quote. */
  async function size(key, zeroForOne, want, probe) {
    const quote = async (amountIn) => (await pub.simulateContract({ address: router, abi: routerAbi, functionName: "quoteExactIn", args: [key, zeroForOne, amountIn], account: me })).result;
    const out0 = await quote(probe);
    if (out0 === 0n) return null;
    let amountIn = (probe * want * 1030n) / (out0 * 1000n) + 1n;
    let out = await quote(amountIn);
    for (let k = 0; k < 3 && out < want; k++) {
      amountIn = (amountIn * want * 1020n) / (out * 1000n) + 1n;
      out = await quote(amountIn);
    }
    return out >= want ? { amountIn, out } : null;
  }

  async function restockOne(id, w) {
    if (!w.active) return;
    const tier = TIERS[w.rarity];
    const deficit = cfg.targets[tier] - Number(w.capsules);
    if (deficit <= 0) return;
    const [sym, decimals] = await Promise.all([
      pub.readContract({ address: w.token, abi: erc20Abi, functionName: "symbol" }).catch(() => w.token),
      pub.readContract({ address: w.token, abi: erc20Abi, functionName: "decimals" }),
    ]);
    const need = w.amountPerPull * BigInt(deficit);
    let have = await pub.readContract({ address: w.token, abi: erc20Abi, functionName: "balanceOf", args: [me] });

    if (have < need) {
      if (closed.size && !isClosed(w.rarity)) {
        summary.skipped.push({ sym, why: `holding the budget to reopen the ${[...closed].map((t) => TIERS[t]).join("/")} tier first` });
        return;
      }
      const px = ref.prices.get(w.token.toLowerCase());
      if (!px || !ref.hypeUsd) {
        summary.skipped.push({ sym, why: "no reference price (Montra API and Dexscreener both unavailable for it)" });
        return;
      }
      // capsule value vs its tier: a pumped token isn't bought at a loss to the machine
      const capsuleHype = (Number(formatUnits(w.amountPerPull, decimals)) * px) / ref.hypeUsd;
      const tierHype = pullHype * cfg.tierValuePulls[tier];
      if (capsuleHype > tierHype * cfg.maxCapsuleCostX) {
        summary.resize.push({ sym, rewardId: id, tier, capsuleHype: capsuleHype.toFixed(5), tierHype: tierHype.toFixed(5), suggestedPerCapsule: Math.round((tierHype * ref.hypeUsd) / px) });
        summary.skipped.push({ sym, why: `capsule now worth ${capsuleHype.toFixed(4)} HYPE, over ${cfg.maxCapsuleCostX}× the ${tier} value (${tierHype.toFixed(4)}); listing needs resizing` });
        return;
      }
      if (capsuleHype < tierHype / cfg.maxCapsuleCostX) summary.resize.push({ sym, rewardId: id, tier, capsuleHype: capsuleHype.toFixed(5), tierHype: tierHype.toFixed(5), suggestedPerCapsule: Math.round((tierHype * ref.hypeUsd) / px) });

      // the token's pool: Montra launch via LaunchLens + registry hook check, else the allowlist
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
      const fairHype = (Number(formatUnits(missing, decimals)) * px) / ref.hypeUsd;
      const tooDear = (paying) => paying > fairHype * (1 + cfg.maxPremiumBps / 10_000);

      const leg = await size(key, zeroForOne, missing, native ? parseEther("0.001") : 10n ** 16n);
      if (!leg) {
        summary.skipped.push({ sym, why: "could not size the swap" });
        return;
      }

      // HYPE needed: the swap itself, or WHYPE → quote for whatever quote the wallet lacks
      let hypeIn = 0n;
      let quoteLeg = null;
      if (native) {
        hypeIn = leg.amountIn;
        if (tooDear(Number(formatEther(hypeIn)))) {
          summary.skipped.push({ sym, why: `quote ${formatEther(hypeIn)} HYPE is over the reference price ${fairHype.toFixed(6)} + ${cfg.maxPremiumBps / 100}%` });
          return;
        }
      } else {
        const route = quoteRoute(quoteToken);
        const qPx = ref.prices.get(quoteToken.toLowerCase());
        if (!route || !qPx) {
          summary.skipped.push({ sym, why: `no HYPE route or reference price for quote ${quoteToken}` });
          return;
        }
        if (tooDear((Number(formatUnits(leg.amountIn, 18)) * qPx) / ref.hypeUsd)) {
          summary.skipped.push({ sym, why: `quote ${formatUnits(leg.amountIn, 18)} KNTQ is over the reference price + ${cfg.maxPremiumBps / 100}%` });
          return;
        }
        const qHave = await pub.readContract({ address: quoteToken, abi: erc20Abi, functionName: "balanceOf", args: [me] });
        if (qHave < leg.amountIn) {
          const qMissing = leg.amountIn - qHave;
          quoteLeg = await size(route.key, route.zeroForOne, qMissing, parseEther("0.001"));
          if (!quoteLeg) {
            summary.skipped.push({ sym, why: "could not size the HYPE → KNTQ swap" });
            return;
          }
          hypeIn = quoteLeg.amountIn;
          if (Number(formatEther(hypeIn)) > ((Number(formatUnits(qMissing, 18)) * qPx) / ref.hypeUsd) * (1 + cfg.maxPremiumBps / 10_000)) {
            summary.skipped.push({ sym, why: `HYPE → KNTQ quote ${formatEther(hypeIn)} HYPE is over the reference price + ${cfg.maxPremiumBps / 100}%` });
            return;
          }
        }
      }
      if (hypeIn > spendable) {
        summary.skipped.push({ sym, why: `budget: needs ${formatEther(hypeIn)} HYPE, ${formatEther(spendable)} available (credit ${formatEther(book.credit())})` });
        return;
      }

      const paid = native ? `${formatEther(hypeIn)} HYPE` : `${formatUnits(leg.amountIn, 18)} KNTQ${quoteLeg ? ` (bought with ${formatEther(hypeIn)} HYPE)` : " (held)"}`;
      if (DRY) {
        summary.bought.push({ sym, dryRun: true, paid, expected: formatUnits(leg.out, decimals) });
        spendable -= hypeIn;
        return;
      }
      const deadline = () => BigInt(Math.floor(Date.now() / 1000) + 300);
      const minOut = (out) => (out * BigInt(10_000 - cfg.slippageBps)) / 10_000n;
      if (quoteLeg) {
        await send({ address: WHYPE, abi: wethAbi, functionName: "deposit", value: hypeIn }, "wrap HYPE");
        spendable -= hypeIn;
        book.add(hypeIn);
        await send({ address: WHYPE, abi: erc20Abi, functionName: "approve", args: [router, hypeIn] }, "WHYPE approve");
        await send({ address: router, abi: routerAbi, functionName: "swapExactIn", args: [{ key: quoteRoute(quoteToken).key, zeroForOne: quoteRoute(quoteToken).zeroForOne, amountIn: hypeIn, minAmountOut: minOut(quoteLeg.out), recipient: me, deadline: deadline() }] }, "HYPE → KNTQ swap");
      }
      if (!native) {
        await send({ address: quoteToken, abi: erc20Abi, functionName: "approve", args: [router, leg.amountIn] }, `${sym} quote approve`);
      }
      const tx = await send(
        { address: router, abi: routerAbi, functionName: "swapExactIn", args: [{ key, zeroForOne, amountIn: leg.amountIn, minAmountOut: minOut(leg.out), recipient: me, deadline: deadline() }], value: native ? leg.amountIn : 0n },
        `${sym} swap`,
      );
      if (native) {
        spendable -= hypeIn;
        book.add(hypeIn);
      }
      have = await pub.readContract({ address: w.token, abi: erc20Abi, functionName: "balanceOf", args: [me] });
      summary.bought.push({ sym, paid, received: formatUnits(have, decimals), tx });
    }

    // 3. deposit whole capsules
    const capsules = Number(have / w.amountPerPull) > deficit ? deficit : Number(have / w.amountPerPull);
    if (capsules > 0 && !DRY) {
      const amt = w.amountPerPull * BigInt(capsules);
      await send({ address: w.token, abi: erc20Abi, functionName: "approve", args: [machine, amt] }, `${sym} approve`);
      const tx = await send({ address: machine, abi: machineAbi, functionName: "addInventory", args: [BigInt(id), capsules] }, `${sym} addInventory`);
      summary.deposited.push({ sym, capsules, tx });
      closed.delete(Number(w.rarity));
    }
  }
}

async function main() {
  const rpc = env("RESTOCK_RPC_URL");
  const expected = Number(env("RESTOCK_EXPECTED_CHAIN_ID", "99901"));
  const machine = env("MACHINE_ADDRESS");
  const api = env("MARKET_DATA_API_URL", "https://api.montramarkets.xyz");
  const [l, r, c] = env("TARGET_CAPSULES", "1,2,3").split(",").map(Number); // legendary,rare,common
  const [vl, vr, vc] = env("TIER_VALUE_PULLS", "5.4,1.35,0.48").split(",").map(Number); // legendary,rare,common
  const cfg = {
    targets: { legendary: l, rare: r, common: c },
    tierValuePulls: { legendary: vl, rare: vr, common: vc },
    maxCapsuleCostX: Number(env("MAX_CAPSULE_COST_X", "2")),
    reserve: parseEther(env("RESERVE_HYPE", "0.05")),
    maxPerRun: parseEther(env("MAX_SPEND_PER_RUN_HYPE", "0.15")),
    maxPerDay: parseEther(env("MAX_SPEND_PER_DAY_HYPE", "0.5")),
    subsidy: parseEther(env("SUBSIDY_HYPE", "0.3")),
    slippageBps: Number(env("SLIPPAGE_BPS", "300")),
    maxPremiumBps: Number(env("MAX_PREMIUM_BPS", "1500")),
  };
  const intervalMs = Number(env("INTERVAL_MS", "600000"));
  const stateFile = env("RESTOCK_STATE_FILE", `${process.env.HOME}/.lychee/restock-ledger.json`);

  const chain = defineChain({ id: expected, name: "Elysium", nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 }, rpcUrls: { default: { http: [rpc] } } });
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
  const book = ledger(stateFile, cfg.subsidy);
  log("info", "restock started", { chainId: id, machine, wallet: me, router, targets: cfg.targets, tierValuePulls: cfg.tierValuePulls, maxCapsuleCostX: cfg.maxCapsuleCostX, reserve: formatEther(cfg.reserve), maxPerRun: formatEther(cfg.maxPerRun), maxPerDay: formatEther(cfg.maxPerDay), budget: book.view(), slippageBps: cfg.slippageBps, dryRun: DRY });

  let stopping = false;
  for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => (stopping = true));
  while (!stopping) {
    try {
      const summary = await runOnce({ pub, wallet, me, machine, cfg, book, lens, router, api });
      const bal = await pub.getBalance({ address: me });
      log(summary.skipped.length ? "warn" : "info", "restock run", { ...summary, swept: formatEther(summary.swept), walletHype: formatEther(bal), budget: book.view() });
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
