# Reveal service

Settles paid pulls by revealing the operator hash chain committed in `HashChainRandomness`. It reveals strictly in request order and can only ever submit the single seed the chain allows, so it cannot pick outcomes. It **can** stop revealing; players are then refunded after the machine's `settlementTimeout`. That trust assumption is why this provider is for testnet, or for a mainnet launch only with explicit, disclosed acceptance (see SECURITY.md).

## Run

```bash
REVEALER_RPC_URL=https://testnet-rpc.elysium.kinetiq.xyz \
REVEALER_EXPECTED_CHAIN_ID=99801 \
RANDOMNESS_ADDRESS=0x… \
CHAIN_FILE=/secure/chain.json \
REVEALER_KEYSTORE=~/.foundry/keystores/lychee-revealer \
REVEALER_KEYSTORE_PASSWORD_FILE=/secure/revealer.pw \
HEALTH_PORT=8787 \
pnpm revealer
```

| Variable | Notes |
|---|---|
| `REVEALER_RPC_URL` | An RPC that accepts writes (Alchemy or Kinetiq). **Not** `rpc.montramarkets.xyz`, which refuses non-Montra contracts |
| `REVEALER_EXPECTED_CHAIN_ID` | Refuses to start on any other chain |
| `RANDOMNESS_ADDRESS` | `HashChainRandomness` |
| `CHAIN_FILE` | Output of `node scripts/hashchain.mjs N`. Anyone holding it can predict every outcome: keep it offline or in a secret manager, never in git |
| `REVEALER_KEYSTORE` + `REVEALER_KEYSTORE_PASSWORD_FILE` | Encrypted v3 keystore (`cast wallet import lychee-revealer --interactive`), preferred |
| `REVEALER_PRIVATE_KEY` | Alternative injected by a secret manager. Never commit or log it |
| `POLL_MS` | Default 2000 |
| `MIN_BALANCE_WEI` | Logs a warning below this gas balance (default 0.01 HYPE) |
| `HEALTH_PORT` | `GET /` returns JSON state, `503` after an error or when the chain is exhausted |

Flags: `--once` reveals everything pending then exits (cron, tests); `--dry-run` reports without sending or loading a key.

## Operational notes

- The signer needs only `OPERATOR_ROLE` on `HashChainRandomness`. Deploy with `REVEALER_ADDRESS=…` so the deploy script grants that role and removes it from the deployer.
- Keep the signer funded for gas: each reveal costs one transaction.
- Run exactly one instance. Two instances would race for the same seed; the loser's transaction simply reverts.
- When fewer than 100 seeds remain it logs `hash chain running low`. Rotating needs zero pending requests: pause new pulls, let the reveal service drain them, run `commitChain(newHead)` from the admin, then point the service at the new file.
- Logs are JSON lines: ship them to your log stack and alert on `level:"error"` and on `/health` returning 503.
