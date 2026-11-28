/**
 * Generates an operator hash chain for HashChainRandomness.
 *
 *   node scripts/hashchain.mjs 10000 > .secrets/chain.json   (directory is git-ignored)
 *
 * chain[0] is a random 32-byte secret; chain[i] = keccak256(chain[i-1]).
 * Commit `head` (= chain[N]) on deployment, then reveal chain[N-1], chain[N-2], …
 * in order. Store the file offline; anyone holding it can predict every outcome.
 */
import { keccak256, stringToBytes, toHex } from "viem";
import { randomBytes } from "node:crypto";

// --local reproduces the throwaway anvil chain baked into Deploy.s.sol. Never use it elsewhere.
const local = process.argv.includes("--local");
const n = local ? 1000 : Number(process.argv[2] ?? 1000);
if (!Number.isInteger(n) || n < 1 || n > 1_000_000) throw new Error("length must be 1..1,000,000");
const chain = [local ? keccak256(stringToBytes("lychee-local-only")) : toHex(randomBytes(32))];
for (let i = 1; i <= n; i++) chain.push(keccak256(chain[i - 1]));
process.stdout.write(JSON.stringify({ createdAt: new Date().toISOString(), length: n, head: chain[n], chain }, null, 2));
process.stderr.write(`head (commit this): ${chain[n]}\n`);
