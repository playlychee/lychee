#!/bin/zsh
# LAUNCH.md step 1 — deploy LycheeMachine + HashChainRandomness to Elysium mainnet.
# Paid pulls stay OFF after this. Foundry asks for the lychee-deployer password.
set -euo pipefail
cd "$(dirname "$0")/.."

RPC=${ELYSIUM_RPC:-https://rpc.elysium.kinetiq.xyz}
OPS=0xad0Ee4AcD34B2d06001078EC351C7d981113D19A
DEPLOYER=0xa09a7CDEF86baEaAf8FBF52AD2707fd713bBd5dD
HEAD=$(node -e 'console.log(require(process.env.HOME+"/.lychee/secrets/mainnet-chain.json").head)')

CHAIN=$(cast chain-id --rpc-url "$RPC")
[[ "$CHAIN" == "99901" ]] || { echo "RPC is on chain $CHAIN, not Elysium mainnet (99901)"; exit 1; }

echo "Lychee mainnet deploy"
echo "  RPC            $RPC (chain $CHAIN)"
echo "  deployer       $DEPLOYER  balance $(cast balance --ether $DEPLOYER --rpc-url "$RPC") HYPE"
echo "  ops wallet     $OPS  (reveal + restock + treasury)"
echo "  price          0.01 HYPE · settlement timeout 1 hour · odds 5% / 25% / 70%"
echo "  chain head     $HEAD"
echo "  paid pulls     OFF after deploy (switched on in step 7)"
echo

forge build --silent
LYCHEE_ALLOW_MAINNET=I_UNDERSTAND CHAIN_HEAD="$HEAD" REVEALER_ADDRESS=$OPS RESTOCKER_ADDRESS=$OPS \
PULL_PRICE_WEI=10000000000000000 SETTLEMENT_TIMEOUT=3600 \
forge script contracts/script/Deploy.s.sol --tc Deploy --rpc-url "$RPC" \
  --broadcast --slow --gas-estimate-multiplier 200 --account lychee-deployer --sender $DEPLOYER

node -e '
const fs = require("fs");
const b = JSON.parse(fs.readFileSync("broadcast/Deploy.s.sol/99901/run-latest.json", "utf8"));
const a = (n) => b.transactions.find((t) => t.transactionType === "CREATE" && t.contractName === n)?.contractAddress;
const block = Math.min(...b.receipts.map((r) => parseInt(r.blockNumber, 16)));
const failed = b.receipts.filter((r) => r.status !== "0x1").length;
const out = { chainId: 99901, machine: a("LycheeMachine"), randomness: a("HashChainRandomness"), deployBlock: block, deployedAt: new Date().toISOString(), failedTx: failed };
fs.mkdirSync(process.env.HOME + "/.lychee", { recursive: true });
fs.writeFileSync(process.env.HOME + "/.lychee/deployment.json", JSON.stringify(out, null, 2));
console.log("\nDeployed:", JSON.stringify(out, null, 2));
if (failed) { console.error("WARNING: " + failed + " transaction(s) failed — do not continue; tell Claude."); process.exit(1); }
'
echo "Saved to ~/.lychee/deployment.json — next: LAUNCH.md step 2."
