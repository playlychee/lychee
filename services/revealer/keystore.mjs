// Decrypts a Web3 Secret Storage v3 keystore (the format `cast wallet import` writes)
// using only node:crypto. Supports scrypt and pbkdf2 KDFs with aes-128-ctr.
import { createDecipheriv, pbkdf2Sync, scryptSync } from "node:crypto";
import { keccak256 } from "viem";

export function decryptKeystore(json, password) {
  const ks = typeof json === "string" ? JSON.parse(json) : json;
  const c = ks.crypto ?? ks.Crypto;
  if (!c || ks.version !== 3) throw new Error("unsupported keystore (expected v3)");
  if (c.cipher !== "aes-128-ctr") throw new Error(`unsupported cipher ${c.cipher}`);
  const p = c.kdfparams;
  const salt = Buffer.from(p.salt, "hex");
  let dk;
  if (c.kdf === "scrypt") {
    dk = scryptSync(Buffer.from(password, "utf8"), salt, p.dklen, { N: p.n, r: p.r, p: p.p, maxmem: 256 * p.n * p.r + 1024 * 1024 });
  } else if (c.kdf === "pbkdf2") {
    if (p.prf !== "hmac-sha256") throw new Error(`unsupported prf ${p.prf}`);
    dk = pbkdf2Sync(Buffer.from(password, "utf8"), salt, p.c, p.dklen, "sha256");
  } else {
    throw new Error(`unsupported kdf ${c.kdf}`);
  }
  const ciphertext = Buffer.from(c.ciphertext, "hex");
  const mac = keccak256(Buffer.concat([dk.subarray(16, 32), ciphertext])).slice(2);
  if (mac !== c.mac.toLowerCase()) throw new Error("wrong keystore password");
  const d = createDecipheriv("aes-128-ctr", dk.subarray(0, 16), Buffer.from(c.cipherparams.iv, "hex"));
  return `0x${Buffer.concat([d.update(ciphertext), d.final()]).toString("hex")}`;
}
