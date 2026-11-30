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

  // Tokenised stocks vs native HYPE — plain Uniswap v4 pools (fee 0.3%, tickSpacing 60, no hook).
  // Pool ids from Dexscreener; keys from the PoolManager Initialize events (tx noted per pool).
  ...stockPool("wNVDAx", "0x11265018bF2d5a99fb71EFaE73aD670203C1dF44", "0x3c916432c8fe3ad1faaee2223e8d1e3fb3a3894ce93218a86e69884efcc229dc"), // tx 0xa50845d8…a1, block 3019940
  ...stockPool("wQQQx", "0x9039Ebd84eE2a0e198EB265E692390762995872C", "0x8b7d407d46cf79729eb5c6e36d53b065feb5bab7c13ae87dbc6bd35b0a3220d2"), // tx 0x35276716…b3, block 4890757
  ...stockPool("wSPYx", "0x437c847644ff22Cbcf0eA56896aA25504Aad93b4", "0xd94125778d903b6eff55896e4b86a1a2ce62a38aca095a3e460d0b4cdc523a85"), // tx 0xdaf29136…67, block 4890746
  ...stockPool("EQTSLA", "0x7559191F12413d122493Fe43dE6d0B4544C6579F", "0x4f7b165032c4fdea9759c96f8f667fed87e8cf0f17d9cf7046ef5918920b18bd"), // tx 0xcfe5eee3…cc, block 4890779
};

function stockPool(symbol, token, poolId) {
  const key = { currency0: "0x0000000000000000000000000000000000000000", currency1: token, fee: 3000, tickSpacing: 60, hooks: "0x0000000000000000000000000000000000000000" };
  return { [token.toLowerCase()]: { symbol, poolId, key } };
}

export const WHYPE = "0xbA876237B0F021A6c6D852d6c26E107997cC5E81";
export const KNTQ = "0xe45a355d9e9cAd2aD85F2d03E3eE3102A036acF0";

/**
 * How to buy a quote asset with HYPE, for tokens quoted in something other than HYPE.
 * KNTQ / WHYPE, Uniswap v4 (≈ $1.4M liquidity, Dexscreener 2026-11-30). Pool id from Dexscreener;
 * key from the PoolManager Initialize event, tx
 * 0x45bd6379fae8313ce34aeb7d57ea13caa7ffdb8fd1f79480b7092da6367aff14, block 5480423.
 * HYPE is wrapped to WHYPE (WHYPE.deposit) and swapped through the same LaunchRouter.
 */
export const QUOTE_POOLS = {
  [KNTQ.toLowerCase()]: {
    symbol: "KNTQ",
    poolId: "0xa3f234a829d1c4a980e9776ccddf4b0c12070e03a0558d1eed2e9c0090d3cd7a",
    key: {
      currency0: WHYPE,
      currency1: KNTQ,
      fee: 8388608, // dynamic-fee flag
      tickSpacing: 50,
      hooks: "0xd47020285b80Bb3f4a4BcbDf4f4D2891ba24BDe3",
    },
  },
};

/** The WHYPE→quote route for `quoteToken`, or null. Same consistency checks as extraPool. */
export function quoteRoute(quoteToken) {
  const p = QUOTE_POOLS[quoteToken.toLowerCase()];
  if (!p) return null;
  if (poolIdOf(p.key).toLowerCase() !== p.poolId.toLowerCase()) throw new Error(`${p.symbol}: pool key does not hash to ${p.poolId}`);
  const q = quoteToken.toLowerCase();
  const c0 = p.key.currency0.toLowerCase();
  const c1 = p.key.currency1.toLowerCase();
  const w = WHYPE.toLowerCase();
  if (!((c0 === w && c1 === q) || (c1 === w && c0 === q))) throw new Error(`${p.symbol}: pool is not ${p.symbol}/WHYPE`);
  // Spending WHYPE: WHYPE is currency0 → zeroForOne true.
  return { key: p.key, zeroForOne: c0 === w };
}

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
