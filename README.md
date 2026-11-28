# Lychee — the fruit of chance

An onchain gacha machine for discovering the tokens of **Elysium**, Kinetiq's L2 for the Hyperliquid ecosystem. Connect a wallet (optional), turn the crank of the Genesis Machine, and reveal a capsule drawn from a curated pool of verified Elysium tokens, with published odds and every result open to verification.

![Lychee homepage](docs/screenshots/home-1440.webp)

> **Status: live on Elysium mainnet.** Every pull is a real onchain pull paid in HYPE (`LycheeMachine` `0xA1F37C7508fe8313134F755F980B27eAA500b703`, `HashChainRandomness` `0x74E67C6425CAcA33a682A3a77760b55Cacf17AD7`). The contracts are **not independently audited**. Randomness is **operator-provided** (an operator hash chain): the operator knows future seeds and could withhold a reveal, which forces a refund after the timeout. A single admin key controls the machine, there has been no legal review, and there are no spending limits or self-exclusion. See [SECURITY.md](SECURITY.md) for residual risks and [LAUNCH.md](LAUNCH.md) for the runbook.

## What's here

| | |
|---|---|
| `/` | Editorial homepage: hero, live ticker, honest stats, token collection, featured machine, rarity, reward market, activity, how it works, fairness, footer |
| `/play` | The Genesis Machine: interactive SVG machine, paid onchain pulls (review → wallet → settlement), capsule reveal, onchain odds and inventory, wallet, claim and refund |
| `/pool` | Discovered → approved → funded, reward market table (filters, search, sort, sparklines), odds, other ecosystem tokens |
| `/activity` | Confirmed onchain pulls (`PullSettled` events) + network pulse |
| `/fairness` | Mechanism, odds, trust boundaries, contract addresses, limitations, observed rarity distribution of recent pulls, and a **verifier** for pull numbers and Elysium tx hashes |
| `/portfolio` | Connected wallet: balance, claimable rewards, confirmed pulls |
| `/about` `/docs` `/faq` `/legal/*` | Product, documentation, FAQ, draft terms, privacy and responsible play |

Live data: prices, 24h change, artwork and 48h sparklines from the [Montra Markets](https://montramarkets.xyz) public API (server-side, cached 20 s); chain health from the Elysium RPC. No fabricated numbers anywhere.

## Quick start

```bash
pnpm install
pnpm dev                       # http://localhost:3000 — boots with no env vars, pointed at the mainnet machine
```

Requirements: Node 20.9+ (tested on 24), pnpm 9+, Foundry for contracts, Python 3 + Pillow/numpy only to regenerate artwork.

```bash
pnpm check                     # eslint, tsc, vitest, forge test, next build
pnpm test:e2e                  # Playwright (PW_CHANNEL=chrome to use an installed Chrome)
pnpm test:onchain              # full local paid-pull stack: anvil + contracts + reveal service + browser
pnpm contracts:build           # forge build + typed ABI export
pnpm ops                       # read-only operational status
pnpm verify:tokens             # re-verify token registry onchain
```

## Repository

```
app/                  routes, API route handlers, icons/OG images
components/
  lychee/             shell, logo, botanical art, sections, prose
  machine/            LycheeMachine SVG, capsule, reveal, experience, odds
  markets/            ticker, reward market, collection, sparkline, activity
  wallet/ fairness/ home/
config/               network (verified), site, machine, token registry
hooks/                market data, onchain/paid machine, inventory, mounted
lib/
  blockchain/         chains, wagmi, protocol readers, generated ABI
  fairness/           onchain outcome derivation (mirrors the contracts)
  machine/            filters
  market-data/        Montra adapter + types
  brand/              emblem geometry, outlined wordmark
contracts/src|test|script   LycheeMachine, HashChainRandomness, Foundry tests, deploy
public/
  artwork/            painted landscapes (AVIF/WebP) + botanical SVGs
  brand/              logo SVGs, PNG icons, social graphics, OFL fonts
  machine/            machine SVG/PNG/WebP (transparent), capsule SVGs
services/keeper/      runs the revealer + restock services together (`pnpm keeper`)
services/revealer/    reveal service that settles paid pulls (hash-chain commit-reveal)
services/restock/     buys reward tokens on Montra with pull proceeds and tops up inventory
scripts/              artwork painter, brand build/render, screenshots, ops, hash chain, token verify
tests/unit|e2e        Vitest + Playwright
docs/                 screenshots, brand sheet
```

## Documentation

- [ARCHITECTURE.md](ARCHITECTURE.md) — system, outcome function, contracts
- [SECURITY.md](SECURITY.md) — threat model, residual risks, launch gate
- [NETWORK.md](NETWORK.md) — verified Elysium configuration and sources
- [TOKEN_REGISTRY.md](TOKEN_REGISTRY.md) — approved tokens and verification
- [DESIGN.md](DESIGN.md) — design system, artwork, machine, logo
- [DEPLOYMENT.md](DEPLOYMENT.md) — frontend, contracts, operations, assets
- [LAUNCH.md](LAUNCH.md) — Elysium mainnet runbook and operations
- [CLAUDE.md](CLAUDE.md) — rules for contributors and agents

## Not affiliated

Lychee is independent. It is not affiliated with Kinetiq, Montra Markets or any token in its pool. Montra is used only as a public market-data source; all artwork, the logo and the machine are original.
