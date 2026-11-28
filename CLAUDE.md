# CLAUDE.md — working on Lychee

@AGENTS.md

Lychee is an onchain gacha machine for discovering Elysium tokens. Read README.md first, then ARCHITECTURE.md.

## Non-negotiables

- **Never fabricate data.** No fake prices, activity, stats, testimonials or partnerships. Failures render "unavailable"; pre-deployment state renders "pre-launch".
- **No demo or simulated pulls.** Every pull shown is a real onchain pull.
- **Paid pulls are live on mainnet** (chain 99901), enabled by the owner on 2026-11-28 before SECURITY.md's launch gate was complete; LAUNCH.md tracks what is outstanding. Never send a mainnet transaction (toggle paid pulls, pause, change price/odds/config, list or withdraw inventory, move proceeds or treasury funds, deploy contracts), swap tokens, or start the keeper without explicit written authorisation from the owner. The owner signs every transaction with their own keystore password.
- **Never invent** RPC URLs, contract addresses, explorer paths or bridge addresses. Add new ones to NETWORK.md with a source.
- Animation never decides outcomes. Outcome first, record, then animate.
- Don't call the system "provably fair" or "audited".

## Commands

```bash
pnpm dev                # http://localhost:3000
pnpm check              # lint + typecheck + vitest + forge test + build
pnpm test:e2e           # Playwright (set PW_CHANNEL=chrome if bundled browsers are missing)
pnpm test:onchain       # local anvil stack: paid pull → reveal → claim, refund, live stats
pnpm contracts:build    # forge build + regenerate lib/blockchain/machine-abi.ts
pnpm ops                # read-only onchain/market health
```

## Conventions

- Next.js 16 with Cache Components: pages are static shells; live data via route handlers that call `connection()`. Read `node_modules/next/dist/docs/` before using unfamiliar APIs.
- Client-only data must not render during hydration: use `useMounted()` or `useSyncExternalStore` with a server snapshot.
- Styling: tokens in `app/globals.css`; component classes live in `@layer components` so Tailwind utilities override them. Use `cn()` (tailwind-merge). 2px radius, 1px lines, serif titles with one italic phrase.
- Grids that collapse to one column need `grid-cols-1` (prevents `min-width:auto` overflow on mobile).
- Outcome math lives only in `lib/fairness/onchain.ts`, which mirrors `LycheeMachine._rarityFor`/`_selectReward` and `HashChainRandomness.reveal`; change both together. The verifier and tests import the same code.
- Contract changes: update tests, run `pnpm contracts:build`, update ARCHITECTURE.md/SECURITY.md.
- Token changes: `config/tokens.ts` + `pnpm verify:tokens` + TOKEN_REGISTRY.md.
