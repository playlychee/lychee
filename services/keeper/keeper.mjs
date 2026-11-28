#!/usr/bin/env node
/**
 * Lychee keeper — runs the reveal service and the restock service together, restarts either
 * one if it exits, and appends their JSON logs to ~/.lychee/logs/.
 *
 *   pnpm keeper            (reads ~/.lychee/keeper.env; see LAUNCH.md)
 *
 * keeper.env holds addresses and file paths only — never a raw key. Both services unlock the
 * ops wallet from its encrypted keystore with the password file.
 */
import { spawn } from "node:child_process";
import { createWriteStream, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const home = process.env.HOME;
const envFile = process.env.KEEPER_ENV || join(home, ".lychee", "keeper.env");
if (!existsSync(envFile)) throw new Error(`missing ${envFile} — see LAUNCH.md step 4`);
const fileEnv = {};
for (const line of readFileSync(envFile, "utf8").split("\n")) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
  if (m) fileEnv[m[1]] = m[2].replace(/^["']|["']$/g, "").replace(/^~(?=\/)/, home);
}
if (Object.keys(fileEnv).some((k) => /PRIVATE_KEY/.test(k))) throw new Error("keeper.env must not contain a raw private key; use the keystore");

const logs = join(home, ".lychee", "logs");
mkdirSync(logs, { recursive: true });

const services = [
  { name: "revealer", script: join(here, "..", "revealer", "revealer.mjs") },
  { name: "restock", script: join(here, "..", "restock", "restock.mjs") },
];
const children = new Map();
let stopping = false;

function start(svc, attempt = 0) {
  const out = createWriteStream(join(logs, `${svc.name}.log`), { flags: "a" });
  const child = spawn(process.execPath, [svc.script], { env: { ...process.env, ...fileEnv }, stdio: ["ignore", "pipe", "pipe"] });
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

console.log(`[keeper] starting revealer + restock (logs: ${logs})`);
for (const s of services) start(s);
for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => {
    stopping = true;
    console.log("[keeper] stopping…");
    for (const c of children.values()) c.kill("SIGTERM");
    setTimeout(() => process.exit(0), 3_000);
  });
}
