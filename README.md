# Lychee — the fruit of chance

An onchain gacha machine for discovering the tokens of **Elysium**, Kinetiq's L2 for the Hyperliquid ecosystem. Connect a wallet (optional), turn the crank of the Genesis Machine, and reveal a capsule drawn from a curated pool of verified Elysium tokens, with published odds and every result open to verification.

![Lychee homepage](docs/screenshots/home-1440.webp)

> **Status: demo.** Pulls are free and transfer nothing. The contracts are written and tested but **not audited and not deployed**, and paid pulls are disabled. Elysium has no documented independent randomness source yet. See [SECURITY.md](SECURITY.md) for the launch gate.

## What's here

| | |
|---|---|
| `/` | Editorial homepage: hero, live ticker, honest stats, token collection, featured machine, rarity, reward market, activity, how it works, fairness, footer |
| `/play` | The Genesis Machine: interactive SVG machine, commit-reveal demo pulls, capsule reveal, odds, inventory, wallet, client seed |
| `/pool` | Discovered → approved → funded, reward market table (filters, search, sort, sparklines), odds, other ecosystem tokens |
| `/activity` | Confirmed onchain pulls (`PullSettled` events) + network pulse; demo pulls kept separate |
| `/fairness` | Mechanism, odds, trust boundaries, contract addresses, limitations, and a **verifier** for demo pull IDs and Elysium tx hashes |
| `/portfolio` | Connected wallet: balance, claimable rewards, confirmed pulls; demo history with rarity breakdown |
| `/about` `/docs` `/faq` `/legal/*` | Product, documentation, FAQ, draft terms, privacy and responsible play |

Live data: prices, 24h change, artwork and 48h sparklines from the [Montra Markets](https://montramarkets.xyz) public API (server-side, cached 20 s); chain health from the Elysium RPC. No fabricated numbers anywhere.

## Quick start

```bash
pnpm install
pnpm dev                       # http://localhost:3000 — boots with no env vars (demo mode)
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
hooks/                market data, demo machine, mounted
lib/
  blockchain/         chains, wagmi, protocol readers, generated ABI
  fairness/           outcome derivation (shared), demo beacon
  machine/            engine, demo store, filters
  market-data/        Montra adapter + types
  brand/              emblem geometry, outlined wordmark
contracts/src|test|script   LycheeMachine, HashChainRandomness, Foundry tests, deploy
public/
  artwork/            painted landscapes (AVIF/WebP) + botanical SVGs
  brand/              logo SVGs, PNG icons, social graphics, OFL fonts
  machine/            machine SVG/PNG/WebP (transparent), capsule SVGs
services/revealer/    reveal service that settles paid pulls (hash-chain commit-reveal)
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
- [CLAUDE.md](CLAUDE.md) — rules for contributors and agents

## Not affiliated

Lychee is independent. It is not affiliated with Kinetiq, Montra Markets or any token in its pool. Montra is used only as a public market-data source; all artwork, the logo and the machine are original.
