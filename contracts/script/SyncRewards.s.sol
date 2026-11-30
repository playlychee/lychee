// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {LycheeMachine} from "../src/LycheeMachine.sol";

/// @notice Makes the machine's active listings match contracts/script/rewards.json — no deposits
///         (the restock service funds them). For each entry:
///           - an active listing with the same token, rarity and amount is kept;
///           - an active listing of the token with a different amount or rarity is retired: its
///             capsules go back to the treasury (the ops wallet, which re-deposits them into the
///             new listing) and it is deactivated;
///           - then the entry is reactivated (if an inactive identical listing exists) or listed.
///         Tokens listed onchain but absent from the file are left untouched.
///
///   MACHINE=0x… forge script contracts/script/SyncRewards.s.sol --tc SyncRewards \
///     --rpc-url <rpc> --broadcast --account lychee-deployer
///
/// The broadcasting account needs OPERATOR_ROLE. Chain 99901 requires LYCHEE_ALLOW_MAINNET=I_UNDERSTAND.
/// Without --broadcast forge only simulates, which prints the plan.
contract SyncRewards is Script {
    struct Reward {
        uint256 amountPerPull;
        uint256 capsules;
        uint256 rarity;
        string symbol;
        address token;
    }

    function run() external {
        if (block.chainid == 99901) {
            require(
                keccak256(bytes(vm.envOr("LYCHEE_ALLOW_MAINNET", string("")))) == keccak256("I_UNDERSTAND"),
                "mainnet listing changes require explicit authorisation"
            );
        }
        LycheeMachine machine = LycheeMachine(payable(vm.envAddress("MACHINE")));
        Reward[] memory rewards = abi.decode(vm.parseJson(vm.readFile("contracts/script/rewards.json"), ".rewards"), (Reward[]));
        address treasury = machine.treasury();
        uint256 changes;

        vm.startBroadcast();
        for (uint256 i = 0; i < rewards.length; i++) {
            Reward memory r = rewards[i];
            require(r.rarity <= 2 && r.amountPerPull > 0 && r.amountPerPull <= type(uint128).max, "bad reward entry");
            // Catches a mis-decoded rewards.json (forge reads quoted 64-bit numbers as strings → 160).
            require(r.amountPerPull >= 10 ** (IERC20Metadata(r.token).decimals() / 2), string.concat("implausibly small amountPerPull for ", r.symbol));
            LycheeMachine.Reward[] memory existing = machine.getRewards();
            bool kept;
            uint256 inactiveMatch = type(uint256).max;
            for (uint256 j = 0; j < existing.length; j++) {
                LycheeMachine.Reward memory w = existing[j];
                if (address(w.token) != r.token) continue;
                bool same = w.rarity == r.rarity && w.amountPerPull == r.amountPerPull;
                if (w.active && same) {
                    kept = true;
                } else if (w.active) {
                    if (w.capsules > 0) machine.withdrawInventory(j, w.capsules, treasury);
                    machine.setRewardActive(j, false);
                    console2.log("retired", r.symbol, j, w.capsules);
                    changes++;
                } else if (same) {
                    inactiveMatch = j;
                }
            }
            if (kept) continue;
            if (inactiveMatch != type(uint256).max) {
                machine.setRewardActive(inactiveMatch, true);
                console2.log("reactivated", r.symbol, inactiveMatch);
            } else {
                uint256 id = machine.listReward(IERC20(r.token), uint8(r.rarity), uint128(r.amountPerPull));
                console2.log("listed", r.symbol, id, r.amountPerPull);
            }
            changes++;
        }
        vm.stopBroadcast();
        console2.log("changes:", changes);
    }
}
