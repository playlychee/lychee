#!/usr/bin/env node
/**
 * Lychee keeper — runs the reveal service and the restock service together, restarts either
 * one if it exits, and appends their JSON logs to ~/.lychee/logs/.
 *
 *   pnpm keeper            (reads ~/.lychee/keeper.env; see LAUNCH.md)
 *
 * keeper.env holds addresses and file paths only — never a raw key. Both services unlock the
 * ops wallet from its encrypted keystore with the password file.
 *
 * Hosted (Railway, see DEPLOYMENT.md): with no keeper.env, configuration comes from the
 * environment. KEEPER_KEYSTORE_B64 / KEEPER_KEYSTORE_PASSWORD_B64 (base64, so no quoting
 * issues) unlock the ops wallet for both services; CHAIN_ROOT + CHAIN_LENGTH replace the
 * chain file. Generate the values with `pnpm keeper:railway-env`. KEEPER_DRY_RUN=1 makes both
 * services plan and log without sending anything.
 */
import { spawn } from "node:child_process";
import { createWriteStream, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const home = process.env.HOME;
const envFile = process.env.KEEPER_ENV || join(home, ".lychee", "keeper.env");
const hosted = !existsSync(envFile);
if (hosted && !process.env.MACHINE_ADDRESS) throw new Error(`missing ${envFile} — see LAUNCH.md step 4 (or set the hosted variables, DEPLOYMENT.md)`);
const fileEnv = {};
for (const line of hosted ? [] : readFileSync(envFile, "utf8").split("\n")) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
  if (m) fileEnv[m[1]] = m[2].replace(/^["']|["']$/g, "").replace(/^~(?=\/)/, home);
}
if (Object.keys(fileEnv).some((k) => /PRIVATE_KEY/.test(k))) throw new Error("keeper.env must not contain a raw private key; use the keystore");

// One ops-wallet secret, decoded once and handed to both services.
const b64 = (k) => (process.env[k] ? Buffer.from(process.env[k], "base64").toString("utf8").trim() : undefined);
const ks = b64("KEEPER_KEYSTORE_B64");
const pw = b64("KEEPER_KEYSTORE_PASSWORD_B64");
if (ks && !pw) throw new Error("KEEPER_KEYSTORE_B64 is set but KEEPER_KEYSTORE_PASSWORD_B64 is missing");
const secretEnv = ks ? { REVEALER_KEYSTORE_JSON: ks, REVEALER_KEYSTORE_PASSWORD: pw, RESTOCK_KEYSTORE_JSON: ks, RESTOCK_KEYSTORE_PASSWORD: pw } : {};
const baseEnv = { ...process.env };
delete baseEnv.KEEPER_KEYSTORE_B64;
delete baseEnv.KEEPER_KEYSTORE_PASSWORD_B64;

const logs = join(home ?? "/tmp", ".lychee", "logs");
mkdirSync(logs, { recursive: true });

const services = [
  { name: "revealer", script: join(here, "..", "revealer", "revealer.mjs") },
  { name: "restock", script: join(here, "..", "restock", "restock.mjs") },
];
const children = new Map();
// KEEPER_DRY_RUN=1: both services plan and log but send nothing (safe first boot on a new host).
const DRY = process.env.KEEPER_DRY_RUN === "1";
let stopping = false;

function start(svc, attempt = 0) {
  const out = createWriteStream(join(logs, `${svc.name}.log`), { flags: "a" });
  const child = spawn(process.execPath, [svc.script, ...(DRY ? ["--dry-run"] : [])], { env: { ...baseEnv, ...fileEnv, ...secretEnv }, stdio: ["ignore", "pipe", "pipe"] });
  children.set(svc.name, child);
  const tee = (chunk) => {
    out.write(chunk);
    for (const line of chunk.toString().split("\n")) {
      if (/"level":"(error|fatal|warn)"/.test(line) || /"msg":"(revealed|restock run|revealer started|restock started)"/.test(line)) {
        process.stdout.write(`[${svc.name}] ${line}\n`);
      }
    }
  };
  child.stdout.on("data", tee);
  child.stderr.on("data", tee);
  child.on("exit", (code) => {
    out.end();
    if (stopping) return;
    const delay = Math.min(60_000, 2_000 * 2 ** attempt);
    console.log(`[keeper] ${svc.name} exited (${code}); restarting in ${delay / 1000}s`);
    setTimeout(() => start(svc, code === 0 ? 0 : attempt + 1), delay);
  });
}

console.log(`[keeper] starting revealer + restock${DRY ? " in DRY RUN (sends nothing)" : ""} (${hosted ? "hosted, config from environment" : envFile}; logs: ${logs})`);
for (const s of services) start(s);
for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => {
    stopping = true;
    console.log("[keeper] stopping…");
    for (const c of children.values()) c.kill("SIGTERM");
    setTimeout(() => process.exit(0), 3_000);
  });
}
