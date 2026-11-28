# LAUNCH — Elysium mainnet runbook

Authorised by the owner on 2026-11-28: paid pulls live now, deployer wallet as admin for now, fresh Lychee wallets. Outstanding and disclosed on the site: no independent audit, operator hash-chain randomness, single admin key, no legal review, no spending limits or self-exclusion.

**Rehearsed** on a fork of Elysium mainnet with `node scripts/fork-rehearsal.mjs --pulls 40`. It covered deploy, list and fund of all 14 real tokens, exact transfers in and out, 40 of 40 pulls settled, and claims exact. The per-token test is `ELYSIUM_FORK_RPC=https://rpc.elysium.kinetiq.xyz forge test --match-contract RewardTokensFork -vv`.

Every command runs from the repo root. Keys never leave your Mac, and you type every password yourself.

## Costs (measured on the fork, base fee 0.5 gwei, HYPE ≈ $63)

| Step | Gas | HYPE |
|---|---|---|
| Deploy (5 tx) | 4.5M | ≈ 0.0023 |
| List + fund 14 rewards (42 tx) | 4.1M | ≈ 0.0021 |
| Enable paid pulls | 30k | ≈ 0.00002 |
| Each player pull (player pays) | ~240k | ≈ 0.00012 |
| Each reveal (reveal wallet pays) | ~162k | ≈ 0.00008 |

Fund the deployer with **0.05 HYPE** and the reveal wallet with **0.2 HYPE**. That covers about 2,500 reveals.

Reward inventory at the current `rewards.json` (the demo allocation, ≈ $1,150 at today's prices) needs these tokens in the deployer wallet before step 5:

| Token | Amount | Token | Amount |
|---|---|---|---|
| MONTRA | 7,200 | TAIL | 90,000 |
| LiquidV | 30,000 | JELLY | 108,000 |
| BLOB | 80,000 | PANTHEON | 150,000 |
| EACCAT | 120,000 | TOKOS | 150,000 |
| NUM | 140,000 | AGI | 240,000 |
| CHAMELEON | 160,000 | LEASH | 300,000 |
| | | KORILA | 300,000 |
| | | ETHEL | 480,000 |

To fund a smaller first batch, run `node scripts/rewards-config.mjs --capsule-scale 0.25` and buy a quarter of each amount. The machine needs at least one capsule in **every** tier to open, and it closes rather than re-weighting if any tier empties.

## 1. Create the wallets

```bash
cast wallet new ~/.foundry/keystores lychee-deployer
```
```bash
cast wallet new ~/.foundry/keystores lychee-revealer
```
```bash
cast wallet address --account lychee-deployer && cast wallet address --account lychee-revealer
```

Store the reveal wallet's password where the reveal service can read it, outside iCloud and owner-only:

```bash
read -s "?lychee-revealer password: " P && printf %s "$P" > ~/.lychee/secrets/revealer.pw && chmod 600 ~/.lychee/secrets/revealer.pw && unset P
```

## 2. Fund the wallets

- Bridge or send HYPE on Elysium: **0.05** to the deployer and **0.2** to the reveal wallet.
- Buy the reward tokens in the table above with the **deployer** address, for example on Montra. Lychee never trades for you.
- Check: `ELYSIUM_RPC=https://rpc.elysium.kinetiq.xyz` then `cast balance --ether $(cast wallet address --account lychee-deployer) --rpc-url $ELYSIUM_RPC`

Use a provider RPC for writes if you have one (`https://elysium-mainnet.g.alchemy.com/v2/<key>`). The public Kinetiq RPC is shared and rate-limited. **Never** use `rpc.montramarkets.xyz`: it refuses Lychee transactions.

## 3. Deploy

The hash chain is already generated at `~/.lychee/secrets/mainnet-chain.json`: 100,000 pulls before rotation. Only its head goes onchain.

```bash
export ELYSIUM_RPC=https://rpc.elysium.kinetiq.xyz
```
```bash
LYCHEE_ALLOW_MAINNET=I_UNDERSTAND \
CHAIN_HEAD=$(node -e 'console.log(require(process.env.HOME+"/.lychee/secrets/mainnet-chain.json").head)') \
REVEALER_ADDRESS=$(cast wallet address --account lychee-revealer) \
PULL_PRICE_WEI=30000000000000000 SETTLEMENT_TIMEOUT=3600 \
forge script contracts/script/Deploy.s.sol --tc Deploy --rpc-url $ELYSIUM_RPC \
  --broadcast --slow --gas-estimate-multiplier 200 --account lychee-deployer
```

Record `LycheeMachine`, `HashChainRandomness` and `Deploy block` from the output. They are also in `broadcast/Deploy.s.sol/99901/run-latest.json`.

```bash
export MACHINE=0x… RANDOMNESS=0x… DEPLOY_BLOCK=…
```

Verify the source on the explorer at https://elysium.kinetiq.xyz/verify-contract (compiler 0.8.28, optimizer 2000 runs, EVM cancun). Or try:

```bash
forge verify-contract $MACHINE contracts/src/LycheeMachine.sol:LycheeMachine --verifier blockscout --verifier-url https://elysium.kinetiq.xyz/api/ --chain 99901 --guess-constructor-args --rpc-url $ELYSIUM_RPC
```

## 4. Start the reveal service

It must run 24/7 before paid pulls open; Vercel can't host it. For launch day this Mac works, but move it to a small always-on server soon. If it stops, players are refunded after the timeout, but their pulls don't settle in the meantime.

```bash
REVEALER_RPC_URL=$ELYSIUM_RPC REVEALER_EXPECTED_CHAIN_ID=99901 RANDOMNESS_ADDRESS=$RANDOMNESS \
CHAIN_FILE=$HOME/.lychee/secrets/mainnet-chain.json \
REVEALER_KEYSTORE=$HOME/.foundry/keystores/lychee-revealer \
REVEALER_KEYSTORE_PASSWORD_FILE=$HOME/.lychee/secrets/revealer.pw \
HEALTH_PORT=8787 pnpm revealer
```

It should log `revealer started` with your reveal address, then idle.

## 5. List and fund the rewards

```bash
LYCHEE_ALLOW_MAINNET=I_UNDERSTAND MACHINE=$MACHINE FUND_DRY_RUN=true \
forge script contracts/script/FundRewards.s.sol --tc FundRewards --rpc-url $ELYSIUM_RPC --sender $(cast wallet address --account lychee-deployer)
```

The dry run prints a `SHORTFALL` line for any token you don't hold enough of. Fix those, then:

```bash
LYCHEE_ALLOW_MAINNET=I_UNDERSTAND MACHINE=$MACHINE \
forge script contracts/script/FundRewards.s.sol --tc FundRewards --rpc-url $ELYSIUM_RPC \
  --broadcast --slow --gas-estimate-multiplier 200 --account lychee-deployer
```

Confirm with `NEXT_PUBLIC_MACHINE_ADDRESS=$MACHINE pnpm ops`: every inventory row ✓ and every tier above 0.

## 6. Point the site at the contracts (Vercel → Settings → Environment Variables, Production)

| Variable | Value |
|---|---|
| `NEXT_PUBLIC_APP_MODE` | `live` |
| `NEXT_PUBLIC_NETWORK` | `mainnet` |
| `NEXT_PUBLIC_MACHINE_ADDRESS` | `$MACHINE` |
| `NEXT_PUBLIC_RANDOMNESS_ADDRESS` | `$RANDOMNESS` |
| `NEXT_PUBLIC_MACHINE_DEPLOY_BLOCK` | `$DEPLOY_BLOCK` |
| `NEXT_PUBLIC_PAID_PULLS_ENABLED` | `true` |
| `NEXT_PUBLIC_PULL_PRICE_HYPE` | `0.03` |
| `NEXT_PUBLIC_APP_URL` | your production URL |
| `LYCHEE_DEMO_SECRET` | output of `openssl rand -hex 32` |
| `ELYSIUM_RPC_URL_SERVER` | provider RPC (optional, recommended) |

Redeploy. `NEXT_PUBLIC_*` values are baked in at build time, so a redeploy is required.

## 7. Open the machine

```bash
cast send $MACHINE "setPaidPullsEnabled(bool)" true --rpc-url $ELYSIUM_RPC --account lychee-deployer
```

Smoke test with your own wallet on the live site:

1. Make one paid pull and watch the reveal service log `revealed … "delivered":true`.
2. Check the reward appears and claim it.
3. Check `/activity` and the homepage stats show it.

## Operations

- **Health:** `NEXT_PUBLIC_MACHINE_ADDRESS=$MACHINE pnpm ops`, plus `curl localhost:8787` for the reveal service.
- **Pause** (stops new pulls; claims and refunds keep working):
  ```bash
  cast send $MACHINE "pause()" --rpc-url $ELYSIUM_RPC --account lychee-deployer
  ```
- **Close paid pulls:** `cast send $MACHINE "setPaidPullsEnabled(bool)" false …`
- **Top up inventory:** edit `contracts/script/rewards.json` (or regenerate it), then rerun step 5. It reuses existing listings.
- **Proceeds:** `cast call $MACHINE "proceeds()(uint256)"`, then `cast send $MACHINE "withdrawProceeds(address,uint256)" <to> <wei> …`. Escrow from unsettled pulls can never be withdrawn.
- **Hash chain low** (below 100 remaining): pause, let pending pulls settle, run `node scripts/hashchain.mjs 100000 > ~/.lychee/secrets/mainnet-chain-2.json`, then `cast send $RANDOMNESS "commitChain(bytes32)" <head> …` and restart the reveal service on the new file.
- **Next hardening:** move admin to a Safe, run the reveal service on a server, get an audit, and add spending limits and self-exclusion.
