import { createCipheriv, randomBytes, scryptSync } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { keccak256, toHex } from "viem";
import { generatePrivateKey } from "viem/accounts";
import { decryptKeystore } from "@/services/revealer/keystore.mjs";
import { chainFromRoot, loadChain, nextSeed } from "@/services/revealer/revealer.mjs";

function makeChain(n: number) {
  const c: `0x${string}`[] = [toHex(randomBytes(32))];
  for (let i = 1; i <= n; i++) c.push(keccak256(c[i - 1]));
  return c;
}

describe("hash chain", () => {
  const dir = mkdtempSync(join(tmpdir(), "lychee-"));
  it("loads a valid chain and walks it backwards from the onchain head", () => {
    const chain = makeChain(5);
    const f = join(dir, "c.json");
    writeFileSync(f, JSON.stringify({ chain }));
    const loaded = loadChain(f);
    expect(nextSeed(loaded, chain[5])).toEqual({ seed: chain[4], remaining: 5 });
    expect(nextSeed(loaded, chain[1])).toEqual({ seed: chain[0], remaining: 1 });
    expect(nextSeed(loaded, chain[0])).toEqual({ seed: null, remaining: 0 });
    expect(keccak256(nextSeed(loaded, chain[3]).seed)).toBe(chain[3]);
  });
  it("rejects a tampered chain", () => {
    const chain = makeChain(4);
    chain[2] = toHex(randomBytes(32));
    const f = join(dir, "bad.json");
    writeFileSync(f, JSON.stringify({ chain }));
    expect(() => loadChain(f)).toThrow(/broken/);
  });
  it("refuses a head that is not in the file", () => {
    expect(() => nextSeed(makeChain(3), toHex(randomBytes(32)))).toThrow(/not in this chain/);
  });
  it("rebuilds the same chain from its root (hosted keeper)", () => {
    const chain = makeChain(6);
    expect(chainFromRoot(chain[0], 6)).toEqual(chain.map((x) => x.toLowerCase()));
    expect(() => chainFromRoot("0x1234", 6)).toThrow(/32-byte/);
    expect(() => chainFromRoot(chain[0], 0)).toThrow(/CHAIN_LENGTH/);
  });
});

describe("keystore", () => {
  it("decrypts a v3 scrypt keystore and rejects a wrong password", () => {
    const pk = generatePrivateKey();
    const salt = randomBytes(32);
    const iv = randomBytes(16);
    const kdfparams = { dklen: 32, n: 1024, r: 8, p: 1, salt: salt.toString("hex") };
    const dk = scryptSync(Buffer.from("correct horse"), salt, 32, { N: 1024, r: 8, p: 1 });
    const c = createCipheriv("aes-128-ctr", dk.subarray(0, 16), iv);
    const ciphertext = Buffer.concat([c.update(Buffer.from(pk.slice(2), "hex")), c.final()]);
    const mac = keccak256(Buffer.concat([dk.subarray(16, 32), ciphertext])).slice(2);
    const ks = { version: 3, crypto: { cipher: "aes-128-ctr", cipherparams: { iv: iv.toString("hex") }, ciphertext: ciphertext.toString("hex"), kdf: "scrypt", kdfparams, mac } };
    expect(decryptKeystore(ks, "correct horse")).toBe(pk);
    expect(() => decryptKeystore(ks, "wrong")).toThrow(/wrong keystore password/);
  });
});
