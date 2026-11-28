/**
 * Writes ~/.lychee/keeper.env for `pnpm keeper` after deployment. Addresses and file paths only —
 * the ops wallet is unlocked from its encrypted keystore with its password file.
 *
 *   node scripts/write-keeper-env.mjs <MACHINE> <RANDOMNESS> [rpc]
 */
import { chmodSync, existsSync, mkdirSync, writeFileSync } from "node:fs";

const [machine, randomness, rpc = "https://rpc.elysium.kinetiq.xyz"] = process.argv.slice(2);
const isAddr = (a) => /^0x[0-9a-fA-F]{40}$/.test(a ?? "");
if (!isAddr(machine) || !isAddr(randomness)) throw new Error("usage: node scripts/write-keeper-env.mjs <MACHINE> <RANDOMNESS> [rpc]");
const home = process.env.HOME;
for (const f of [`${home}/.foundry/keystores/lychee-revealer`, `${home}/.lychee/secrets/revealer.pw`, `${home}/.lychee/secrets/mainnet-chain.json`]) {
  if (!existsSync(f)) throw new Error(`missing ${f}`);
}
const env = `# Lychee keeper — written ${new Date().toISOString()}. No keys in this file.
REVEALER_RPC_URL=${rpc}
REVEALER_EXPECTED_CHAIN_ID=99901
RANDOMNESS_ADDRESS=${randomness}
CHAIN_FILE=~/.lychee/secrets/mainnet-chain.json
REVEALER_KEYSTORE=~/.foundry/keystores/lychee-revealer
REVEALER_KEYSTORE_PASSWORD_FILE=~/.lychee/secrets/revealer.pw
HEALTH_PORT=8787

RESTOCK_RPC_URL=${rpc}
RESTOCK_EXPECTED_CHAIN_ID=99901
MACHINE_ADDRESS=${machine}
RESTOCK_KEYSTORE=~/.foundry/keystores/lychee-revealer
RESTOCK_KEYSTORE_PASSWORD_FILE=~/.lychee/secrets/revealer.pw
RESTOCK_ADDRESS=0xad0Ee4AcD34B2d06001078EC351C7d981113D19A
# legendary,rare,common capsules kept per token
TARGET_CAPSULES=1,2,3
# never spend below this on tokens (gas money)
RESERVE_HYPE=0.05
MAX_SPEND_PER_RUN_HYPE=0.35
MAX_SPEND_PER_DAY_HYPE=0.5
SLIPPAGE_BPS=300
MAX_PREMIUM_BPS=1500
INTERVAL_MS=600000
`;
mkdirSync(`${home}/.lychee`, { recursive: true });
writeFileSync(`${home}/.lychee/keeper.env`, env.replaceAll("~/", `${home}/`));
chmodSync(`${home}/.lychee/keeper.env`, 0o600);
console.log(`wrote ${home}/.lychee/keeper.env`);
