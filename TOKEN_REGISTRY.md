# TOKEN_REGISTRY

Source of truth: [`config/tokens.ts`](config/tokens.ts). Re-verify any time with `pnpm verify:tokens`.

## Three sets — never conflated

| Set | Meaning | Count (2026-11-27) |
|---|---|---|
| **Discovered** | Any token the Montra API returns for Elysium | ~110,000 (`/api/tokens` total) |
| **Approved** | Verified by contract address and listed in the live machine | 16 (top 15 + Melyon) |
| **Funded** | Deposited in the deployed `LycheeMachine` — the only tokens that can ever be won | read live onchain (`/pool`, `pnpm ops`) |

The UI labels each set explicitly (`/pool`). "Approved" is not an endorsement and not financial advice.

## Approved tokens — Montra top 15 by market cap (snapshot 2026-11-28)

The owner's rule: the gacha holds Montra's top 15, plus tokens the owner adds deliberately (see *Owner additions* below). The list is a fixed snapshot so a token pumped for a day can't enter automatically; refresh it deliberately with `pnpm sync:top15 --write`. Rarity by rank: #1–2 Legendary, #3–6 Rare, #7–15 Common. Per-capsule quantities are sized from live prices to ≈ $3.40 / $0.85 / $0.30, which gives an average payout of ≈ 94% of a 0.01 HYPE pull at snapshot prices. All are Montra launches. `symbol()` and `decimals()` were read onchain, and each pool's hook was checked against the Montra registry (`isKnownHook`).

| # | Symbol | Name | Address | Dec | Quote | Rarity | Qty / capsule | Launch capsules |
|---|---|---|---|---|---|---|---|---|
| 1 | MONTRA | Montra | `0x063f7cc5339f92a5fd7baf3d22233044fda1f327` | 18 | KNTQ | Legendary | 200 | 1 |
| 2 | LiquidV | LiquidV | `0xd12609ddb1cd18280c7c14fb2cb5091cfea37f2d` | 18 | HYPE | Legendary | 1,000 | 1 |
| 3 | EACCAT | eaccat | `0x32193afd14c53f12c45a4c04eca9f7ba98e3ec71` | 18 | HYPE | Rare | 690 | 2 |
| 4 | BLOB | Blob | `0x547a2a9c5af6e4372ead794e80eaf3f42dbbaaac` | 18 | KNTQ | Rare | 750 | 2 |
| 5 | TOKOS | Tokos Rates | `0xe2b8bcb648a842127efe2a5a773b2628c11f0a2b` | 18 | HYPE | Rare | 2,900 ¹ | 2 |
| 6 | NUM | Numpay | `0xe9c952cd198ff412113a465d34ff2c233f6f4ca1` | 18 | HYPE | Rare | 1,200 | 2 |
| 7 | CHAMELEON | CHAMELEON | `0xd662d66ec991a3eae4ecbda34327264c53d4cf38` | 18 | HYPE | Common | 540 | 3 |
| 8 | TAIL | TAIL | `0xc6333959d096f151dee397ac56c9259a1127b870` | 18 | HYPE | Common | 680 | 3 |
| 9 | UNSEEN | unseen | `0x6d1523348ad84210ee51d08676618ff5dd2b2819` | 18 | HYPE | Common | 150 ¹ | 3 |
| 10 | YTR | Yutori | `0x5ebd8efb0ff0387702365ec0baccda20621f54eb` | 18 | HYPE | Common | 360 ¹ | 3 |
| 11 | PANTHEON | Pantheon | `0x892723bf41f2e1af70adb1ff19036810888473a3` | 18 | HYPE | Common | 890 | 3 |
| 12 | JELLY | Jellysium | `0xc6673922b09570711675873f9dbd3b389117163b` | 18 | HYPE | Common | 930 | 3 |
| 13 | AGI | Agorian | `0x74f811f35134d73221e5491135e4c8f963316953` | 18 | HYPE | Common | 1,100 | 3 |
| 14 | TESTICLES | TESTICLES | `0x236feecd909ff562e775318c77781f4946c33b3b` | 18 | HYPE | Common | 1,400,000 | 3 |
| 15 | KLASH | Klash | `0x13d3fdfb6ff58c79bc8821ab9a7700b78a319373` | 18 | HYPE | Common | 5,900 ¹ | 3 |

¹ Re-sized 2026-12-01 with `pnpm rewards:plan --write` (was 1,200 / 790 / 800 / 1,600): their price had moved the capsule outside 0.5×–2× of its tier value. See DEPLOYMENT.md → *Resizing capsules*.

## Owner additions

Kept in `ADDITIONS` in `config/tokens.ts`; `pnpm sync:top15 --write` never touches them.

| Symbol | Name | Address | Dec | Quote | Rarity | Qty / capsule | Launch capsules | Added |
|---|---|---|---|---|---|---|---|---|
| Melyon | Melyon | `0x2449631e56494cfd6b54486cfaeefb2e6473cf05` | 18 | KNTQ | Common | 1,800 | 3 | 2026-11-30, owner request |

**Melyon** is not a Montra launch. Its address comes from the Dexscreener pair the owner linked (`0xbb1184dc…6ac97`). Its only pool is Uniswap v4 against KNTQ, with a hook that is not in the Montra registry. Because of that:
- the site takes its market data (price, image, 24h volume) from Dexscreener for that exact pair and links its market to Dexscreener;
- the restock service buys it only through that pool, which is allowlisted in `services/restock/pools.mjs` (the key must hash to the pool id);
- like MONTRA and BLOB it is bought with KNTQ, which the restock service buys with HYPE first (below). About 3.6 KNTQ buys its 3 capsules (fork rehearsal, 2026-11-30).

1,800 per capsule ≈ $0.31 at $0.000171 (Dexscreener, 2026-11-30), the common tier's target. It moved +3,500% in the 24h before it was added, so its value per capsule may drift a long way; resize the listing if it does.

## Tokenised stocks

Added 2026-12-01 at the owner's request, in the **Rare** tier, 2 capsules each. Kept in `STOCKS` in `config/tokens.ts`; `sync:top15` never touches them.

| Symbol | Tracks | Issuer | Address | Dec | Qty / capsule (≈ $0.90) | Pool |
|---|---|---|---|---|---|---|
| wNVDAx | NVIDIA | xStocks (Backed) | `0x11265018bf2d5a99fb71efae73ad670203c1df44` | 18 | 0.0059 | HYPE, $21k |
| wQQQx | Invesco QQQ | xStocks (Backed) | `0x9039ebd84ee2a0e198eb265e692390762995872c` | 18 | 0.0014 | HYPE, $14k |
| wSPYx | SPDR S&P 500 | xStocks (Backed) | `0x437c847644ff22cbcf0ea56896aa25504aad93b4` | 18 | 0.0012 | HYPE, $10k |
| EQTSLA | Tesla | EQX (EQX SPC Ltd., BVI) | `0x7559191f12413d122493fe43de6d0b4544c6579f` | 8 | 0.0022 | HYPE, $8k |

- **Not shares.** Each is a token from a third-party issuer that tracks a share or fund price. xStocks are tracker certificates from Backed and are **not offered to US persons**; EQX tokens are limited-recourse debt instruments backed by shares. No shareholder rights pass through Lychee.
- **Disclosed on the site**: a "Tokenised stock" badge on every card and row, a disclosure panel on /pool, a line on the reveal screen, an FAQ entry and a Terms clause. The machine can't stop an ineligible player from winning one; the Terms put that responsibility on the player. The owner chose to list them with disclosures and was advised to get a legal opinion.
- **Excluded**: xyz:NVDA3L and xyz:ANT3L (leveraged NAV tokens), EQSPCX and EQANT (USDC pools only).
- **Restocking**: plain Uniswap v4 pools against native HYPE, allowlisted in `services/restock/pools.mjs`. Reference prices come from Montra's quote-asset list (HyperCore spot), else Dexscreener.
- **Transfers**: exact in and out of the machine on a mainnet fork (`RewardTokensFork`).
- **Artwork**: Dexscreener has none for these pairs, so the issuers' token icons are self-hosted in `public/tokens/` (copied 2026-12-01 from CoinGecko's listings of the same products: Wrapped NVIDIA / SP500 / Nasdaq xStock, Tesla (EQX Tokenized Stock)). Used only when the market source has no image.

## KNTQ-quoted tokens

MONTRA, BLOB and Melyon are quoted in KNTQ (`0xe45a355d9e9cad2ad85f2d03e3ee3102a036acf0`). The restock service buys them HYPE → WHYPE → KNTQ → token: the KNTQ/WHYPE Uniswap v4 pool (≈ $1.4M liquidity on 2026-11-30; NETWORK.md) is allowlisted in `services/restock/pools.mjs`. (An earlier note here said Elysium had no HYPE→KNTQ pool; that was wrong.) On a fork (2026-11-30), filling all three from empty took ≈ 37 KNTQ ≈ 0.13 HYPE: MONTRA ≈ 25, BLOB ≈ 8.4, Melyon ≈ 3.6.

## Verification status per check

| Check | Status |
|---|---|
| Contract address from official source | ✓ top 15 via Montra API; Melyon via its Dexscreener pair (base token) |
| `symbol()` / `decimals()` onchain | ✓ all 16 (`pnpm verify:tokens`) |
| Active market with 24h volume and holders | ✓ all 16 (see script output; Dexscreener doesn't publish Melyon's holder count) |
| Artwork source | Montra `imageUrl` (Montra metadata API or IPFS gateways); rendered with a monogram fallback, `referrerPolicy=no-referrer` |
| Transfer behaviour (fee-on-transfer, rebasing, blocklist, pausable, hooks) | ✓ all 16 (Melyon added 2026-11-30): exact transfers into the machine (`addInventory` exact-amount check) and out (`withdrawInventory`, `claim`) on a mainnet fork. See `contracts/test/fork/RewardTokensFork.t.sol` and `scripts/fork-rehearsal.mjs`. |
| Impersonation | Symbols can be copied on Montra; only the addresses above are trusted. MONTRA's address matches the Montra registry onchain. |

## Considered and excluded

- Tokens with content unsuitable for a general audience (e.g. the 14th-largest token by market cap at selection time) were skipped regardless of liquidity.
- Tokens whose price is quoted in leveraged or synthetic assets (e.g. `xyz:NVDA3L` quotes) were excluded for clarity.

## Adding a token

1. Get its address from an official source; never from a ticker search alone.
2. Add it to `config/tokens.ts` with rarity and `quantity` (tokens per capsule, the onchain listing amount).
3. Run `pnpm verify:tokens` — it must print ✓.
4. Before funding: fork-test transfers, confirm decimals in the funding script, then `listReward` + `addInventory` from the operator multisig.
