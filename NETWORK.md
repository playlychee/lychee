# NETWORK — Elysium integration (verified)

Lychee targets **Elysium**, Kinetiq's Arbitrum Orbit L2 for the Hyperliquid ecosystem — not Vulcan Forged's unrelated "Elysium" (chain IDs 1338/1339). Every value below was checked on **2026-11-27**. "Verified" means read from an official source *and* confirmed live where possible.

## Mainnet

| Item | Value | Status |
|---|---|---|
| Name | Elysium | Verified (Kinetiq docs) |
| Chain ID | `99901` | Verified — `eth_chainId` → `0x1863d` on both public RPCs; Montra `/api/config.chainId` |
| Native currency | HYPE, 18 decimals | Verified (Montra RPC docs, Kinetiq docs) |
| Parent chain | HyperEVM, chain `999` | Verified (Kinetiq docs) |
| Stack | Arbitrum Orbit (Nitro, ArbOS 61), AnyTrust DA, run with Conduit | Verified (Kinetiq docs) |
| Public read RPC | `https://rpc.elysium.kinetiq.xyz` | Verified live; CORS `*`; shared, rate-limited — use a provider in production |
| Provider RPC | `https://elysium-mainnet.g.alchemy.com/v2/{KEY}` (+ `wss://`) | Documented by Kinetiq; key required |
| Montra RPC | `https://rpc.montramarkets.xyz` | Verified; **restricted** — see below |
| Explorer | `https://elysium.kinetiq.xyz/explorer` | Verified (docs) |
| Explorer address page | `https://elysium.kinetiq.xyz/address/<addr>` | Verified (docs) |
| Explorer tx page | `https://elysium.kinetiq.xyz/tx/<hash>` | **Pattern assumed** (Blockscout-standard). Pages sit behind a bot check and could not be fetched. Configurable via `explorerTxPath` |
| Explorer API | `https://elysium.kinetiq.xyz/api` (Etherscan-style) | Verified live (`gettxreceiptstatus`) |
| Bridge | `https://elysium.kinetiq.xyz/bridge` | Verified (official nav) |
| Lychee token (LYCHEE) | `0x4d853f4434ff5177de363413e3723dcd3ec4e8db` | Supplied by the project owner 2026-11-29; verified onchain (`name` Lychee, `symbol` LYCHEE, 18 decimals). Buy page `https://montramarkets.xyz/token/<addr>` resolves |
| Melyon token (reward) | `0x2449631e56494cfd6B54486cfaEEfb2E6473CF05` | Requested by the project owner 2026-11-30 via its Dexscreener pair `https://dexscreener.com/elysium/0xbb1184dc4ad6a043722b5614e31a594372ed93c858a72edd3110af635e56ac97`; the Dexscreener API (`https://api.dexscreener.com/tokens/v1/elysium/<addr>`) gives this base token. Verified onchain (`name`/`symbol` Melyon, 18 decimals, supply 1e9). Not a Montra launch |
| Melyon / KNTQ pool (Uniswap v4) | id `0xbb1184dc…6ac97`; key `currency0` Melyon, `currency1` KNTQ `0xe45a355d9e9cAd2aD85F2d03E3eE3102A036acF0`, fee `0x800000` (dynamic), tickSpacing 200, hooks `0xe0dEF4221b9840a610D4e7d55812a79A6431a8eC` | Read from the PoolManager `Initialize` event (tx `0x69cfa198…10c8`, block 13134407); the key hashes to the pool id. The hook is **not** in the Montra registry. Montra's LaunchRouter quotes and swaps it |
| Tokenised stocks (rewards) | wNVDAx `0x11265018bf2d5a99fb71efae73ad670203c1df44`, wQQQx `0x9039ebd84ee2a0e198eb265e692390762995872c`, wSPYx `0x437c847644ff22cbcf0ea56896aa25504aad93b4` (xStocks, Backed); EQTSLA `0x7559191f12413d122493fe43de6d0b4544c6579f` (EQX) | Montra `/api/config` quote assets (USD from HyperCore), 2026-12-01; onchain name/symbol/decimals read (EQTSLA 8 decimals, others 18); same bytecode as KNTQ (bridged HyperCore asset). Added at the owner's request |
| Stock / HYPE pools (Uniswap v4) | wNVDAx `0x3c916432…29dc`, wQQQx `0x8b7d407d…20d2`, wSPYx `0xd9412577…3a85`, EQTSLA `0x4f7b1650…18bd`; key currency0 native HYPE, fee 3000, tickSpacing 60, no hook | Pool ids from the Dexscreener API; keys from PoolManager `Initialize` events (blocks 3019940, 4890757, 4890746, 4890779), each hashing to its id. Liquidity $8k–21k (2026-12-01) |
| WHYPE (wrapped HYPE) | `0xbA876237B0F021A6c6D852d6c26E107997cC5E81` | Onchain `name`/`symbol` WHYPE, 18 decimals; EIP-1967 proxy (impl `0xf098387f303b6bbfe9da7cb16f70639b76430542`); `deposit()` simulates. Quote token of the KNTQ pool on Dexscreener |
| KNTQ / WHYPE pool (Uniswap v4) | id `0xa3f234a829d1c4a980e9776ccddf4b0c12070e03a0558d1eed2e9c0090d3cd7a`; key `currency0` WHYPE, `currency1` KNTQ, fee `0x800000` (dynamic), tickSpacing 50, hooks `0xd47020285b80Bb3f4a4BcbDf4f4D2891ba24BDe3` | Pool id from the Dexscreener API (≈ $1.4M liquidity, 2026-11-30); key from the PoolManager `Initialize` event (tx `0x45bd6379…ff14`, block 5480423), hashes to the id. Montra's LaunchRouter quotes and swaps it |
| Dexscreener API | `https://api.dexscreener.com/tokens/v1/elysium/<addr,…>` | Public, no key (docs.dexscreener.com). Melyon's market data on the site; restock reference prices when Montra's API refuses the host (it blocks Railway) |
| Uniswap v4 PoolManager | `0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1` | `LaunchRouter.poolManager()` (router from the Montra registry `get("router")`) |
| Blocks | ~100 ms; receipts ~300 ms | Verified (docs) |
| Batches to HyperEVM | ~every 15 min; `finalized` trails `latest` by up to ~15 min | Verified (docs + live) |
| Withdrawals to HyperEVM | ~24 h challenge period | Verified (Kinetiq docs) |
| Min base fee | 0.5 gwei (live `baseFeePerGas` `0x1dcd6500`) | Verified |
| Block gas limit | 32M | Verified (docs) |
| Sequencer | Single sequencer, priority-fee ordering | Verified (docs) |

## Testnet

| Item | Value |
|---|---|
| Chain ID | `99801` (live `0x185d9`) |
| RPC | `https://testnet-rpc.elysium.kinetiq.xyz` |
| Explorer | `https://elysium.kinetiq.xyz/testnet-explorer` |
| Parent | HyperEVM testnet (998) |

## Write paths

- **Contract deployment**: Kinetiq docs state "nothing Elysium-specific is required to deploy"; standard Foundry/Hardhat, no allowlist documented. Blob transactions are unsupported. Deploy through a provider RPC (Alchemy) or the Kinetiq RPC.
- **Kinetiq public RPC sends**: `eth_sendRawTransaction` is reachable (a malformed tx was decoded, not refused). Montra's health endpoint shows HTTP 429s sending to it — expect rate limits. *Accepting a valid send was not tested* (no funds were moved).
- **Montra RPC is not a general RPC.** Sends are limited to Montra contracts, `LaunchRouter.swapExactIn`, Universal Router `execute` on Montra pools, Permit2 `approve`, `ArbSys.withdrawEth` and plain HYPE transfers. Everything else — including deploying or calling Lychee — is refused with `-32003 scope`. Lychee never uses it for writes.
- **Delayed inbox (forced inclusion)**: sign the Elysium tx, then call `sendL2Message(0x04 ‖ signedTx)` on the HyperEVM Inbox `0xce59f8B65ad41C9DAE4c07A0571a39824bD92cff`. Documented by Montra; usable as a censorship-resistant fallback. Lychee does not automate it.

## Randomness

No VRF, Pyth Entropy or Chainlink deployment is documented for Elysium. On this Orbit chain `difficulty` is `1` and `mixHash`/`prevrandao` carry L1 data — **not usable randomness**. A HyperCore market-data precompile is planned, which is price data, not randomness. Consequence: paid pulls stay disabled (see SECURITY.md).

## Canonical deployments used by the app

| Contract | Address |
|---|---|
| Multicall3 | `0xcA11bde05977b3631167028862bE2a173976CA11` |
| WHYPE | `0xbA876237B0F021A6c6D852d6c26E107997cC5E81` |
| USDC | `0xb47c4C8F73F009CC0C0d3f92B388d13E293F0B65` |
| Permit2 | `0x000000000022D473030F116dDEE9F6B43aC78BA3` |
| CREATE2 deployer (Arachnid) | `0x4e59b44847b379578588920cA78FbF26c0B4956C` |
| CreateX | `0xba5Ed099633D3B313e4D5F7bdc1305d3c28ba5Ed` |

HyperEVM-side rollup contracts: Inbox `0xce59…2cff`, Rollup `0x508C173dFe5F737B3493195Bf785d71fA76fD217`, Bridge `0x503D572157113fAaaD4DbeD2647Bb10b949216B6`, Outbox `0xeC6B106DfA14428FE5Eec2a4065a7be599f02728`.

Montra registry (`0xF1E2FA75422F889e565F3142bdbf60B28dce2aa7`) and its entries were read onchain and match `/api/config`; Lychee only uses Montra as a market-data source.

## Wallets

- Add network: name *Elysium*, chain `99901`, symbol `HYPE`, decimals `18`, RPC above, explorer above. wagmi's `switchChain` adds it automatically when the wallet supports `wallet_addEthereumChain`.
- MetaMask keeps an existing Elysium RPC selected even after re-adding — users may need to pick the new RPC manually.
- Bridge deposits must come from a plain EOA: a smart wallet or a 7702-delegated account gets credited to a different, uncontrolled L2 address (Montra docs).

## Runtime verification in the app

- `/api/network` calls `eth_chainId` + `eth_blockNumber` server-side and reports `ok | mismatch | down`; the header status dot uses it.
- `scripts/ops.mjs` asserts the RPC chain ID against `NEXT_PUBLIC_CHAIN_ID`.
- `scripts/verify-tokens.mjs` re-reads every registry token onchain.

## Sources

- https://elysium.kinetiq.xyz/docs/connecting-to-elysium · /docs/building-on-elysium · /docs/contract-addresses (served as `.md`)
- https://montramarkets.xyz/docs/rpc · /docs/api · /docs/elysium (the older montraxyz.com copies are outdated; `api.montraxyz.com` no longer resolves)
