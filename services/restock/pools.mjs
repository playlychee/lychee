/**
 * Pools the restock service may buy through that are NOT Montra launches.
 *
 * Montra launches are found through Montra's LaunchLens and their hook is checked against the
 * Montra registry. A token listed here skips that lookup and uses exactly this Uniswap v4 pool
 * key, through the same Montra LaunchRouter (it swaps any pool on the shared PoolManager).
 * Nothing else is trusted: the key must hash to the recorded pool id, and only the token named
 * here is ever bought through it.
 */
import { encodeAbiParameters, keccak256 } from "viem";

export const EXTRA_POOLS = {
  // Melyon / KNTQ, Uniswap v4. Pool id from its Dexscreener pair; key from the PoolManager
  // (0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1) Initialize event, tx
  // 0x69cfa19817a5edbf3261540bdd8a42cb4dfa838d75cc1940e2350962169810c8, block 13134407.
  "0x2449631e56494cfd6b54486cfaeefb2e6473cf05": {
    symbol: "Melyon",
    poolId: "0xbb1184dc4ad6a043722b5614e31a594372ed93c858a72edd3110af635e56ac97",
    key: {
      currency0: "0x2449631e56494cfd6B54486cfaEEfb2E6473CF05", // Melyon
      currency1: "0xe45a355d9e9cAd2aD85F2d03E3eE3102A036acF0", // KNTQ
      fee: 8388608, // dynamic-fee flag (0x800000): the hook sets the fee
      tickSpacing: 200,
      hooks: "0xe0dEF4221b9840a610D4e7d55812a79A6431a8eC",
    },
  },
};

/** Uniswap v4 PoolId: keccak256(abi.encode(PoolKey)). */
export function poolIdOf(key) {
  return keccak256(
    encodeAbiParameters(
      [{ type: "address" }, { type: "address" }, { type: "uint24" }, { type: "int24" }, { type: "address" }],
      [key.currency0, key.currency1, key.fee, key.tickSpacing, key.hooks],
    ),
  );
}

/**
 * The allowlisted pool for `token`, or null. Throws if the entry is inconsistent (wrong id, or
 * the token isn't one side of the pool) so a bad edit can't send a swap anywhere unexpected.
 */
export function extraPool(token) {
  const p = EXTRA_POOLS[token.toLowerCase()];
  if (!p) return null;
  if (poolIdOf(p.key).toLowerCase() !== p.poolId.toLowerCase()) throw new Error(`${p.symbol}: pool key does not hash to ${p.poolId}`);
  const t = token.toLowerCase();
  const is0 = p.key.currency0.toLowerCase() === t;
  if (!is0 && p.key.currency1.toLowerCase() !== t) throw new Error(`${p.symbol}: token is not in its pool`);
  // Buying the token spends the other side: token is currency0 → swap 1→0 (zeroForOne false).
  return { key: p.key, zeroForOne: !is0, quoteToken: is0 ? p.key.currency1 : p.key.currency0 };
}
