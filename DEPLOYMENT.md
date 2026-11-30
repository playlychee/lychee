# DEPLOYMENT

## 1. Frontend (Vercel or any Node host)

The app needs **no secrets** to run. With no env vars set it boots on Elysium mainnet, pointed at the live deployment baked into `config/machine.ts` (`MAINNET_DEPLOYMENT`).

```bash
pnpm install
pnpm check            # lint, typecheck, unit tests, forge tests, production build
```

Vercel: import the repo, framework *Next.js*, install `pnpm install`, build `pnpm build`. Set at least:

| Variable | Value |
|---|---|
| `NEXT_PUBLIC_APP_URL` | your production URL (metadata + OG) |
| `ELYSIUM_RPC_URL_SERVER` | provider RPC with key (server-only), recommended |
| `NEXT_PUBLIC_X_URL` | official X account, once it exists |

Everything else defaults safely (see `.env.example`). Rate limiting is in-memory per instance; add a shared store (Upstash) if you scale out.

Self-hosting: `pnpm build && pnpm start` behind a reverse proxy that sets `x-forwarded-for`.

### Wallets: Reown AppKit
The connect modal is Reown AppKit (`lib/blockchain/appkit.ts`) over the wagmi adapter (`lib/blockchain/wagmi.ts`): browser wallets via EIP-6963 plus WalletConnect for mobile/QR. The Reown project ID is built in (it is public); `NEXT_PUBLIC_REOWN_PROJECT_ID` overrides it. In the Reown dashboard, keep the project's allowed domains to `lychee.money` (and `localhost` for development). Email/social logins, swaps, onramp, send/receive, history and Reown analytics are disabled.

## 2. Contracts

### Local end-to-end (Anvil)

```bash
anvil
pnpm contracts:build
forge script contracts/script/Deploy.s.sol --tc Deploy --rpc-url local --broadcast \
  --unlocked --sender 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266
```

This deploys `HashChainRandomness`, `LycheeMachine` and three funded mock tokens. Paid pulls stay off. To exercise a full pull locally:

```bash
M=<LycheeMachine>; R=<HashChainRandomness>; A=0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266
cast send $M "setPaidPullsEnabled(bool)" true --rpc-url local --unlocked --from $A
cast send $M "pull(bytes32)" 0x01 --value 0.01ether --rpc-url local --unlocked --from $A
# local chain secret is keccak("lychee-local-only") iterated; reveal chain[999]:
SEED=$(node -e 'const {keccak256,stringToBytes}=require("viem");let s=keccak256(stringToBytes("lychee-local-only"));const c=[s];for(let i=0;i<1000;i++){s=keccak256(s);c.push(s)}console.log(c[999])')
cast send $R "reveal(bytes32)" $SEED --rpc-url local --unlocked --from $A
NEXT_PUBLIC_CHAIN_ID=31337 ELYSIUM_RPC_URL_SERVER=http://127.0.0.1:8545 MACHINE_ADDRESS=$M pnpm ops
LYCHEE_LOCAL_MACHINE=$M pnpm test     # runs the onchain reader integration test
```

Point the app at it with `NEXT_PUBLIC_NETWORK=local`, `NEXT_PUBLIC_MACHINE_ADDRESS=$M`, `NEXT_PUBLIC_RANDOMNESS_ADDRESS=$R`.

### Full local paid-pull test (one command)

```bash
PW_CHANNEL=chrome pnpm test:onchain          # add --keep to leave anvil + app running for manual testing
```

Starts Anvil, deploys with a 5-minute settlement timeout and a dedicated reveal signer, enables paid pulls, builds an isolated copy of the app (`.next-e2e`) pointed at Anvil, and drives a real browser with an injected test wallet through: connect → review → confirm → settlement by the reveal service → reveal → claim; a timed-out pull → refund; live stats, activity and portfolio.

### Testnet (Elysium 99801)

```bash
cast wallet import lychee-deployer --interactive          # encrypted keystore, never a raw key
node scripts/hashchain.mjs 10000 > .secrets/chain.json      # keep offline; prints the head
CHAIN_HEAD=<head> forge script contracts/script/Deploy.s.sol --tc Deploy \
  --rpc-url elysium_testnet --broadcast --account lychee-deployer
```

Add `REVEALER_ADDRESS=<reveal signer>` to the deploy command so the reveal key gets only `OPERATOR_ROLE` on the randomness contract. Then:

1. Grant `OPERATOR_ROLE` (inventory) and `PAUSER_ROLE` on the machine to separate keys.
2. List and fund testnet reward tokens (`listReward`, `addInventory`).
3. Run the reveal service (`services/revealer/README.md`) against the testnet RPC with `CHAIN_FILE=.secrets/chain.json`.
4. Enable paid pulls on the contract (`setPaidPullsEnabled(true)`) — testnet only.
5. Deploy the app with `NEXT_PUBLIC_NETWORK=testnet`, `NEXT_PUBLIC_MACHINE_ADDRESS`, `NEXT_PUBLIC_RANDOMNESS_ADDRESS`, `NEXT_PUBLIC_MACHINE_DEPLOY_BLOCK`. Paid pulls are offered whenever a machine is configured; `NEXT_PUBLIC_PAID_PULLS_ENABLED=false` hides them (maintenance).

### Mainnet (Elysium 99901) — **requires explicit authorisation**

Do not proceed until every box in SECURITY.md's launch gate is checked and the authorisation is written down. The deploy script refuses chain 99901 unless `LYCHEE_ALLOW_MAINNET=I_UNDERSTAND`. Use a provider RPC (not Montra's — it refuses non-Montra contracts). The admin role must be a multisig. Deployment never enables paid pulls; that is a separate, separately-authorised admin transaction after funding.

Verify sources on the explorer's *Verify contract* page (`https://elysium.kinetiq.xyz/verify-contract`).

## 3. Operations

```bash
pnpm revealer        # reveal service (see services/revealer/README.md)
pnpm ops             # read-only health: chain ID, config, pause, tier cover, inventory vs balances, events, market freshness
pnpm verify:tokens   # re-verify registry tokens onchain + against Montra
```

State changes (fund, withdraw, pause, enable) are Foundry/Safe transactions from authorised roles only. The web app has no admin surface by design — privileged credentials never touch the frontend.

### Hosted keeper (Railway)

The keeper (revealer + restock) must run nonstop, which Vercel can't do. It runs as one Railway service built from `services/keeper/Dockerfile` (`railway.json`: Dockerfile build, one replica, always restart). Only the keeper ships in the image.

Configuration comes from the service's variables instead of `~/.lychee/keeper.env`:

1. `pnpm keeper:railway-env` writes `~/.lychee/railway.env` (mode 600): the keeper.env addresses and limits, `RESTOCK_STATE_FILE=/data/restock-ledger.json`, `CHAIN_ROOT` + `CHAIN_LENGTH` (the revealer rebuilds the chain in memory and checks it against the onchain head at startup), and the ops keystore and password as base64 (`KEEPER_KEYSTORE_B64`, `KEEPER_KEYSTORE_PASSWORD_B64`). It verifies the keystore unlocks to `RESTOCK_ADDRESS` and the root rebuilds the committed head. Never print or commit this file; delete it after pasting.
2. Railway → New Project → Deploy from GitHub → this repo. Add a **Volume** mounted at `/data` (keeps the daily spend cap across restarts).
3. Variables → Raw Editor: paste the file, plus `KEEPER_DRY_RUN=1` for the first boot. Logs should show `DRY RUN`, `revealer started … remaining`, `restock started` and a `restock run`.
4. Stop any other keeper (a second copy would double-buy), remove `KEEPER_DRY_RUN`, and let it redeploy.

#### Restock budget — players pay for restocking

The restock service spends only **what players paid for pulls** (proceeds it sweeps from the machine) plus **`SUBSIDY_HYPE`** of the operator's own HYPE (default 0.3, the ops wallet's balance above the reserve on 2026-11-30). The running total lives in `RESTOCK_STATE_FILE` (`/data` volume) as `credit` = subsidy + swept proceeds − HYPE spent, and every `restock run` log line shows it under `budget`. When credit runs out the service waits for more pulls; it never dips further into the operator's money. Raising `SUBSIDY_HYPE` adds only the difference.

| Variable | Default | Meaning |
|---|---|---|
| `SUBSIDY_HYPE` | 0.3 | Most of the operator's own HYPE restocking may ever use |
| `MAX_SPEND_PER_RUN_HYPE` / `MAX_SPEND_PER_DAY_HYPE` | 0.15 / 0.5 | Rate limits on top of the credit |
| `RESERVE_HYPE` | 0.05 (Railway: 0.015 since 2026-12-01) | Always kept for reveal and restock gas (a reveal costs ≈ 0.00005 HYPE) |
| `TIER_VALUE_PULLS` | 5.4,1.35,0.48 | Target capsule value per tier (legendary, rare, common) in pulls; ≈ 94% average payout at 5% / 25% / 70% odds |
| `MAX_CAPSULE_COST_X` | 2 | A capsule worth more than this × its tier value isn't bought; the listing needs resizing |
| `MAX_PREMIUM_BPS` | 1500 | Max quote premium over the reference price (Montra API, else Dexscreener) |

**Empty tiers first.** `pull()` needs every tier stocked, so a tier with no free capsule closes the machine — and a closed machine earns no proceeds. The service therefore refills a closed tier first (cheapest capsule first) and holds its budget back from the other tiers until that tier is open again.

Tokens quoted in KNTQ (MONTRA, BLOB, Melyon) are bought HYPE → WHYPE → KNTQ → token through the KNTQ/WHYPE pool allowlisted in `services/restock/pools.mjs`.

**`rewards.json` amounts are bare JSON integers.** Forge's `vm.parseJson` decodes quoted numbers that fit in 64 bits as strings, which silently corrupts the struct (a 0.0059-token stock capsule was read as 160 wei in a fork rehearsal). `node scripts/rewards-config.mjs` (also run by `rewards:plan --write`) writes numbers; JS readers use `scripts/rewards-json.mjs`; `SyncRewards`/`FundRewards` refuse an implausibly small amount.

**Resizing capsules.** Prices drift, and a capsule's token amount is fixed per listing. `pnpm rewards:plan` shows each capsule's value against its tier; `--write` re-sizes any outside 0.5×–2× to the tier value (in `config/tokens.ts` and `rewards.json`). `pnpm rewards:sync` then applies `rewards.json` onchain with the deployer key: new listings, and resized ones re-listed (old capsules return to the ops wallet and are re-deposited by the keeper). It simulates and shows the plan first, and asks before broadcasting.

Whoever can read these variables can sign as the ops wallet and predict outcomes: keep 2FA on the Railway account and limit who has access. If the keeper is down, pulls stay pending and players can refund after `settlementTimeout` (1 hour).

## 4. Regenerating assets

```bash
pnpm artwork                 # landscapes → public/artwork (deterministic)
pnpm brand                   # emblem/wordmark SVGs → public/brand, app/icon.svg
pnpm dev &                   # then, with the server up:
pnpm brand:render http://localhost:3000   # machine PNG/SVG, capsules, favicons, OG, social
pnpm screenshots http://localhost:3000 docs/screenshots
```
