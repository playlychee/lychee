# LAUNCH — Elysium mainnet runbook (automated)

Owner decisions on 2026-11-28:
- Paid pulls live now, at **0.01 HYPE** per pull.
- Rewards are **Montra's top 15** as a fixed snapshot (`pnpm sync:top15 --write` to refresh).
- About **$25 of starting inventory** with the rest kept as reserve.
- **Restocking is automated** from pull proceeds.
- The deployer wallet is admin for now.

Still outstanding, and disclosed on the site: no independent audit, operator hash-chain randomness, a single admin key, no legal review, and no spending limits or self-exclusion.

**Rehearsed** on a fork of Elysium mainnet against Montra's real pools (`node scripts/fork-automation.mjs --budget 0.45 --pulls 60`):

- The restock service bought all 15 tokens and deposited 35 capsules for **0.28 HYPE**.
- **60 of 60** pulls settled.
- Three automatic restocks swept the proceeds and refilled every tier. The machine ended full and open.

Every token transfers in and out exactly (`ELYSIUM_FORK_RPC=https://rpc.elysium.kinetiq.xyz forge test --match-contract RewardTokensFork -vv`).

## Wallets

| Wallet | Address | Holds | Can |
|---|---|---|---|
| `lychee-deployer` (admin) | `0xa09a7CDEF86baEaAf8FBF52AD2707fd713bBd5dD` | The reserve | Everything: config, pause, withdraw. Use it only for setup and emergencies |
| `lychee-revealer` (ops, hot) | `0xad0Ee4AcD34B2d06001078EC351C7d981113D19A` | The working float + proceeds | Reveal pulls; top up **existing** rewards; sweep proceeds to itself. It **cannot** withdraw inventory, change odds, pause, or touch escrow |

The ops wallet's keystore password is in `~/.lychee/secrets/revealer.pw`. The hash chain is in `~/.lychee/secrets/mainnet-chain.json`. Both are owner-only and outside iCloud.

## Money plan (HYPE ≈ $62.7)

| | HYPE | ≈ USD |
|---|---|---|
| Deployer now | 1.71 | $107 |
| → send to ops wallet for starting inventory + gas (step 3) | 0.25 | $16 |
| Ops wallet after top-up (has 0.236) | ≈ 0.49 | $31 |
| of which starting inventory (capped by `MAX_SPEND_PER_RUN_HYPE=0.35`) | ≈ 0.30 | ≈ $19 |
| of which kept for gas (`RESERVE_HYPE`, never spent on tokens) | 0.05 | $3 |
| **Deployer reserve, untouched by automation** | ≈ 1.45 | ≈ $91 |

**MONTRA and BLOB** (and **Melyon**, added 2026-11-30) are priced in **KNTQ**, and there's no HYPE→KNTQ pool on Elysium. Until the ops wallet holds some KNTQ (bought on HyperEVM and bridged), the service lists them but can't fund them. The machine still opens: LiquidV covers Legendary and three tokens cover Rare. The site shows MONTRA and BLOB as "not funded". About 6 KNTQ (≈ $1.30) covers their first capsules, and the service converts it automatically.

**What the platform can lose:** at most the tokens deposited, plus gas. The contract can never pay out more than its inventory, and closes rather than overpaying. Average payout is ≈ 94% of the price at the time of the snapshot, so over many pulls Lychee keeps roughly 6% before swap fees (~3%) and gas. Token prices move, and a run of Legendary hits can empty a tier; the machine then closes until the next restock (every 10 minutes).

## 1. Deploy (asks for the deployer password)

```bash
export ELYSIUM_RPC=https://rpc.elysium.kinetiq.xyz
```
```bash
LYCHEE_ALLOW_MAINNET=I_UNDERSTAND CHAIN_HEAD=$(node -e 'console.log(require(process.env.HOME+"/.lychee/secrets/mainnet-chain.json").head)') REVEALER_ADDRESS=0xad0Ee4AcD34B2d06001078EC351C7d981113D19A RESTOCKER_ADDRESS=0xad0Ee4AcD34B2d06001078EC351C7d981113D19A PULL_PRICE_WEI=10000000000000000 SETTLEMENT_TIMEOUT=3600 forge script contracts/script/Deploy.s.sol --tc Deploy --rpc-url $ELYSIUM_RPC --broadcast --slow --gas-estimate-multiplier 200 --account lychee-deployer
```

Record the addresses from the output (they're also in `broadcast/Deploy.s.sol/99901/run-latest.json`):

```bash
export MACHINE=0x… RANDOMNESS=0x… DEPLOY_BLOCK=…
```

## 2. List the top 15 (asks for the deployer password)

```bash
LYCHEE_ALLOW_MAINNET=I_UNDERSTAND MACHINE=$MACHINE LIST_ONLY=true forge script contracts/script/FundRewards.s.sol --tc FundRewards --rpc-url $ELYSIUM_RPC --broadcast --slow --gas-estimate-multiplier 200 --account lychee-deployer
```

## 3. Move the working float to the ops wallet (asks for the deployer password)

```bash
cast send 0xad0Ee4AcD34B2d06001078EC351C7d981113D19A --value 0.25ether --rpc-url $ELYSIUM_RPC --account lychee-deployer
```

## 4. Configure and dry-run the keeper

```bash
node scripts/write-keeper-env.mjs $MACHINE $RANDOMNESS
```

This writes `~/.lychee/keeper.env` (addresses and paths only, never a key). Preview the initial purchase without sending anything:

```bash
set -a && source ~/.lychee/keeper.env && set +a && node services/restock/restock.mjs --once --dry-run
```

Check the planned swaps: amounts per token, total under 0.35 HYPE, and only MONTRA and BLOB skipped for lack of KNTQ.

## 5. Start the keeper (reveal + restock, 24/7)

```bash
pnpm keeper
```

On its first run it buys the starting inventory, then restocks every 10 minutes from proceeds. Vercel can't host it. This Mac works to start with, but it must stay awake and online; for 24/7 operation run it on Railway (DEPLOYMENT.md → Hosted keeper). If the keeper stops, pulls stay pending and players can reclaim after one hour.

Check the machine is open: `NEXT_PUBLIC_MACHINE_ADDRESS=$MACHINE pnpm ops`. Every tier should be above 0.

## 6. Point the site at the contracts (Vercel → Settings → Environment Variables, Production)

| Variable | Value |
|---|---|
| `NEXT_PUBLIC_NETWORK` | `mainnet` |
| `NEXT_PUBLIC_MACHINE_ADDRESS` | `$MACHINE` |
| `NEXT_PUBLIC_RANDOMNESS_ADDRESS` | `$RANDOMNESS` |
| `NEXT_PUBLIC_MACHINE_DEPLOY_BLOCK` | `$DEPLOY_BLOCK` |
| `NEXT_PUBLIC_PULL_PRICE_HYPE` | `0.01` |
| `NEXT_PUBLIC_APP_URL` | your production URL |

Redeploy, since `NEXT_PUBLIC_*` values are baked in at build time.

The current mainnet deployment (`LycheeMachine` `0xA1F37C7508fe8313134F755F980B27eAA500b703`, `HashChainRandomness` `0x74E67C6425CAcA33a682A3a77760b55Cacf17AD7`, deploy block 12142727) is baked into `config/machine.ts` as `MAINNET_DEPLOYMENT`, so the address and block variables are only needed to point at a different deployment. Leave `NEXT_PUBLIC_PAID_PULLS_ENABLED` unset; setting it to `false` hides pulls for maintenance.

## 7. Open the machine (asks for the deployer password)

```bash
cast send $MACHINE "setPaidPullsEnabled(bool)" true --rpc-url $ELYSIUM_RPC --account lychee-deployer
```

Smoke test from your own wallet on the live site: one pull, settled within seconds, then claim.

## Operations

- **Health:** `NEXT_PUBLIC_MACHINE_ADDRESS=$MACHINE pnpm ops`; logs in `~/.lychee/logs/`; reveal health at `curl localhost:8787`.
- **Pause** (stops new pulls; claims and refunds keep working):
  ```bash
  cast send $MACHINE "pause()" --rpc-url $ELYSIUM_RPC --account lychee-deployer
  ```
- **Add money to the automation:** send HYPE from the deployer to the ops wallet. Raise `MAX_SPEND_PER_DAY_HYPE` in `keeper.env` only if you mean to.
- **Bigger tiers:** set `TARGET_CAPSULES=2,4,6` (legendary, rare, common) in `keeper.env` and restart the keeper.
- **Refresh the top 15:** `pnpm sync:top15` (preview), then `--write`, regenerate `rewards.json`, and repeat step 2 for new tokens. Deactivate dropped ones with `setRewardActive(id,false)` from the deployer.
- **Hash chain low** (warning under 100): pause, let pending pulls settle, generate a new chain, run `commitChain(head)` from the deployer, and point `CHAIN_FILE` at the new file.
- **Next hardening:** move admin to a Safe, run the keeper on a server, get an audit, add spending limits.
