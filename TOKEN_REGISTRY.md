# TOKEN_REGISTRY

Source of truth: [`config/tokens.ts`](config/tokens.ts). Re-verify any time with `pnpm verify:tokens`.

## Three sets — never conflated

| Set | Meaning | Count (2026-11-27) |
|---|---|---|
| **Discovered** | Any token the Montra API returns for Elysium | ~110,000 (`/api/tokens` total) |
| **Approved** | Verified by contract address and eligible for the *demo* machine | 14 |
| **Funded** | Deposited in a deployed `LycheeMachine` — the only tokens that can ever be won | **0** (not deployed) |

The UI labels each set explicitly (`/pool`). "Approved" is not an endorsement and not financial advice.

## Approved tokens

All on Elysium mainnet (99901). `symbol()` and `decimals()` read onchain via `cast call` against `rpc.elysium.kinetiq.xyz`; address matches Montra `/api/tokens/{address}`. All are Montra launches at stage `graduated`.

| Symbol | Name | Address | Dec | Quote | Rarity | Demo qty / capsule | Demo capsules |
|---|---|---|---|---|---|---|---|
| MONTRA | Montra | `0x063f7cc5339f92a5fd7baf3d22233044fda1f327` | 18 | KNTQ | Legendary | 600 | 12 |
| LiquidV | LiquidV | `0xd12609ddb1cd18280c7c14fb2cb5091cfea37f2d` | 18 | HYPE | Legendary | 2,500 | 12 |
| BLOB | Blob | `0x547a2a9c5af6e4372ead794e80eaf3f42dbbaaac` | 18 | KNTQ | Rare | 2,000 | 40 |
| EACCAT | eaccat | `0x32193afd14c53f12c45a4c04eca9f7ba98e3ec71` | 18 | HYPE | Rare | 3,000 | 40 |
| NUM | Numpay | `0xe9c952cd198ff412113a465d34ff2c233f6f4ca1` | 18 | HYPE | Rare | 3,500 | 40 |
| CHAMELEON | CHAMELEON | `0xd662d66ec991a3eae4ecbda34327264c53d4cf38` | 18 | HYPE | Rare | 4,000 | 40 |
| TAIL | TAIL | `0xc6333959d096f151dee397ac56c9259a1127b870` | 18 | HYPE | Common | 1,500 | 60 |
| JELLY | Jellysium | `0xc6673922b09570711675873f9dbd3b389117163b` | 18 | HYPE | Common | 1,800 | 60 |
| PANTHEON | Pantheon | `0x892723bf41f2e1af70adb1ff19036810888473a3` | 18 | HYPE | Common | 2,500 | 60 |
| TOKOS | Tokos Rates | `0xe2b8bcb648a842127efe2a5a773b2628c11f0a2b` | 18 | HYPE | Common | 2,500 | 60 |
| AGI | Agorian | `0x74f811f35134d73221e5491135e4c8f963316953` | 18 | HYPE | Common | 4,000 | 60 |
| LEASH | Leash | `0x0d442948a8748f0296af853c85ec054d875c010f` | 18 | HYPE | Common | 5,000 | 60 |
| KORILA | KORILA | `0x7e7384e8c7e622e0bbf5813c399ffa4adb22dc44` | 18 | HYPE | Common | 5,000 | 60 |
| ETHEL | ETHEL | `0xfcd09d66de0092c2f9112458a55737bf4e5a98fd` | 18 | KNTQ | Common | 8,000 | 60 |

Rarity was assigned by market-cap tier at the time of selection; demo quantities target roughly $1 / $3 / $10 of value at 2026-11-27 prices. **These are demo parameters, not a reward model.** Live estimated values are shown in the UI and change with the market.

KNTQ (quote asset) is `0xe45a355d9e9cad2ad85f2d03e3ee3102a036acf0` (from Montra `/api/config`).

## Verification status per check

| Check | Status |
|---|---|
| Contract address from official source (Montra API) | ✓ all 14 |
| `symbol()` / `decimals()` onchain | ✓ all 14 (`pnpm verify:tokens`) |
| Active market with 24h volume and holders | ✓ all 14 (see script output) |
| Artwork source | Montra `imageUrl` (Montra metadata API or IPFS gateways); rendered with a monogram fallback, `referrerPolicy=no-referrer` |
| Transfer behaviour (fee-on-transfer, rebasing, blocklist, pausable, hooks) | **Not tested.** Required before funding: fork-test a transfer into and out of the machine for each token. The contract additionally rejects fee-on-transfer at `addInventory`. |
| Impersonation | Symbols can be copied on Montra; only the addresses above are trusted. MONTRA's address matches the Montra registry onchain. |

## Considered and excluded

- Tokens with content unsuitable for a general audience (e.g. the 14th-largest token by market cap at selection time) were skipped regardless of liquidity.
- Tokens whose price is quoted in leveraged or synthetic assets (e.g. `xyz:NVDA3L` quotes) were excluded for clarity.

## Adding a token

1. Get its address from an official source; never from a ticker search alone.
2. Add it to `config/tokens.ts` with rarity, demo quantity and capsules.
3. Run `pnpm verify:tokens` — it must print ✓.
4. Before funding: fork-test transfers, confirm decimals in the funding script, then `listReward` + `addInventory` from the operator multisig.
