#!/usr/bin/env node
/**
 * Builds the environment for the hosted keeper (Railway) from the local setup.
 *
 *   pnpm keeper:railway-env
 *
 * Reads ~/.lychee/keeper.env, the ops keystore, its password file and the hash-chain file,
 * checks they fit together, and writes ~/.lychee/railway.env (mode 600) for pasting into the
 * Railway service's Variables → Raw Editor. Secrets are never printed. The output file holds
 * the ops wallet keystore + password and the chain root: anyone with it can sign as the ops
 * wallet and predict every outcome. Delete it after pasting.
 */
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { privateKeyToAccount } from "viem/accounts";
import { chainFromRoot } from "../services/revealer/revealer.mjs";
import { decryptKeystore } from "../services/revealer/keystore.mjs";

const home = process.env.HOME;
const envFile = process.env.KEEPER_ENV || join(home, ".lychee", "keeper.env");
const out = join(home, ".lychee", "railway.env");
if (!existsSync(envFile)) throw new Error(`missing ${envFile}`);

const local = {};
for (const line of readFileSync(envFile, "utf8").split("\n")) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
  if (m) local[m[1]] = m[2].replace(/^["']|["']$/g, "").replace(/^~(?=\/)/, home);
}
const need = (k) => {
  if (!local[k]) throw new Error(`${k} missing from ${envFile}`);
  return local[k];
};

// Ops wallet: one keystore unlocks both services; prove it decrypts to the restock address.
const keystore = readFileSync(need("REVEALER_KEYSTORE"), "utf8").trim();
const password = readFileSync(need("REVEALER_KEYSTORE_PASSWORD_FILE"), "utf8").trim();
if (local.RESTOCK_KEYSTORE && readFileSync(local.RESTOCK_KEYSTORE, "utf8").trim() !== keystore) {
  throw new Error("revealer and restock use different keystores — the hosted keeper expects one ops wallet");
}
const address = privateKeyToAccount(decryptKeystore(keystore, password)).address;
if (local.RESTOCK_ADDRESS && address.toLowerCase() !== local.RESTOCK_ADDRESS.toLowerCase()) {
  throw new Error(`keystore unlocks ${address}, but RESTOCK_ADDRESS is ${local.RESTOCK_ADDRESS}`);
}

// Hash chain: ship only the root; prove it rebuilds the committed head.
const file = JSON.parse(readFileSync(need("CHAIN_FILE"), "utf8"));
const root = file.chain[0];
const length = file.chain.length - 1;
const rebuilt = chainFromRoot(root, length);
if (rebuilt[length] !== file.head.toLowerCase()) throw new Error("chain root does not rebuild the committed head");

const skip = new Set(["CHAIN_FILE", "REVEALER_KEYSTORE", "REVEALER_KEYSTORE_PASSWORD_FILE", "RESTOCK_KEYSTORE", "RESTOCK_KEYSTORE_PASSWORD_FILE", "HEALTH_PORT", "RESTOCK_STATE_FILE"]);
const vars = Object.entries(local).filter(([k]) => !skip.has(k));
vars.push(
  ["RESTOCK_STATE_FILE", "/data/restock-ledger.json"],
  ["CHAIN_ROOT", root],
  ["CHAIN_LENGTH", String(length)],
  ["KEEPER_KEYSTORE_B64", Buffer.from(keystore).toString("base64")],
  ["KEEPER_KEYSTORE_PASSWORD_B64", Buffer.from(password).toString("base64")],
);

writeFileSync(out, `${vars.map(([k, v]) => `${k}=${v}`).join("\n")}\n`, { mode: 0o600 });
chmodSync(out, 0o600);
console.log(`Wrote ${out} (${vars.length} variables, mode 600) for ops wallet ${address}.`);
console.log(`Variables: ${vars.map(([k]) => k).join(", ")}`);
console.log("Open it, copy everything into Railway → your keeper service → Variables → Raw Editor, save, then delete the file.");
