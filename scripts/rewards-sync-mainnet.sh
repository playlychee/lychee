#!/bin/zsh
# Make the live machine's listings match contracts/script/rewards.json: list new rewards and
# re-list resized ones (old capsules go back to the ops wallet, which re-deposits them).
# No deposits — the restock service funds everything. Foundry asks for the lychee-deployer password.
#
#   pnpm rewards:sync            # simulate and show the plan, then ask before broadcasting
set -euo pipefail
cd "$(dirname "$0")/.."
RPC=${ELYSIUM_RPC:-https://rpc.elysium.kinetiq.xyz}
DEPLOYER=0xa09a7CDEF86baEaAf8FBF52AD2707fd713bBd5dD
MACHINE=${MACHINE:-0xA1F37C7508fe8313134F755F980B27eAA500b703}
export LYCHEE_ALLOW_MAINNET=I_UNDERSTAND MACHINE

echo "Plan for machine $MACHINE (simulation, nothing sent):"
forge script contracts/script/SyncRewards.s.sol --tc SyncRewards --rpc-url "$RPC" --sender $DEPLOYER 2>&1 \
  | grep -E "retired|listed|reactivated|changes:" || true
echo
read "go?Broadcast these changes with the lychee-deployer key? [y/N] "
[[ "$go" == [yY] ]] || { echo "Nothing sent."; exit 0; }

forge script contracts/script/SyncRewards.s.sol --tc SyncRewards --rpc-url "$RPC" \
  --broadcast --slow --gas-estimate-multiplier 200 --account lychee-deployer --sender $DEPLOYER

echo
echo "Onchain rewards: $(cast call $MACHINE 'rewardCount()(uint256)' --rpc-url "$RPC"). The keeper on Railway funds the new listings on its next run (≤ 10 min)."
