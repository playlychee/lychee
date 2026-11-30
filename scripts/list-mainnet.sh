#!/bin/zsh
# LAUNCH.md step 2 — list every reward in rewards.json (no deposits; the keeper funds them).
# Idempotent: rewards already listed with the same token, rarity and amount are skipped, so a
# re-run lists only new entries (e.g. Melyon, 2026-11-30).
# Foundry asks for the lychee-deployer password.
set -euo pipefail
cd "$(dirname "$0")/.."
RPC=${ELYSIUM_RPC:-https://rpc.elysium.kinetiq.xyz}
DEPLOYER=0xa09a7CDEF86baEaAf8FBF52AD2707fd713bBd5dD
MACHINE=$(node -e 'console.log(require(process.env.HOME+"/.lychee/deployment.json").machine)')

echo "Listing rewards on machine $MACHINE"
node -e '
const r = JSON.parse(require("fs").readFileSync("contracts/script/rewards.json", "utf8").replace(/"amountPerPull": (\d+)/g, "\"amountPerPull\": \"$1\"")).rewards;
const t = ["common","rare","legendary"];
for (const x of r) console.log("  " + x.symbol.padEnd(10) + " " + t[x.rarity].padEnd(9) + " " + (BigInt(x.amountPerPull) / 10n**18n).toString().padStart(9) + " per capsule  " + x.token);
console.log("  " + r.length + " rewards");'
echo

LYCHEE_ALLOW_MAINNET=I_UNDERSTAND MACHINE=$MACHINE LIST_ONLY=true \
forge script contracts/script/FundRewards.s.sol --tc FundRewards --rpc-url "$RPC" \
  --broadcast --slow --gas-estimate-multiplier 200 --account lychee-deployer --sender $DEPLOYER

echo
echo "Onchain rewards: $(cast call $MACHINE 'rewardCount()(uint256)' --rpc-url "$RPC") — next: LAUNCH.md step 3."
