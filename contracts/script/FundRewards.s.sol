// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {LycheeMachine} from "../src/LycheeMachine.sol";

/// @notice Lists (if needed) and funds every reward in contracts/script/rewards.json.
///         Idempotent: an existing listing with the same token, rarity and amount is reused,
///         so re-running only tops up inventory. Never enables paid pulls.
///
///   MACHINE=0x… forge script contracts/script/FundRewards.s.sol --tc FundRewards \
///     --rpc-url <rpc> --broadcast --account lychee-deployer
///
/// The broadcasting account must hold OPERATOR_ROLE and own the tokens. Chain 99901 requires
/// LYCHEE_ALLOW_MAINNET=I_UNDERSTAND. Set FUND_DRY_RUN=true to only print the plan.
contract FundRewards is Script {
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
                "mainnet funding requires explicit authorisation"
            );
        }
        LycheeMachine machine = LycheeMachine(payable(vm.envAddress("MACHINE")));
        bool dry = vm.envOr("FUND_DRY_RUN", false);
        // LIST_ONLY: create the listings without depositing (the restock service funds them).
        bool listOnly = vm.envOr("LIST_ONLY", false);
        string memory path = vm.envOr("REWARDS_FILE", string("contracts/script/rewards.json"));
        Reward[] memory rewards = abi.decode(vm.parseJson(vm.readFile(path), ".rewards"), (Reward[]));

        LycheeMachine.Reward[] memory existing = machine.getRewards();
        address funder = msg.sender;
        uint256 shortfalls;

        // Pre-flight: make sure the funder holds enough of every token before sending anything.
        for (uint256 i = 0; i < rewards.length; i++) {
            Reward memory r = rewards[i];
            uint256 need = r.amountPerPull * r.capsules;
            uint256 have = IERC20(r.token).balanceOf(funder);
            if (have < need) {
                console2.log("SHORTFALL", r.symbol, need - have);
                shortfalls++;
            }
        }
        require(dry || listOnly || shortfalls == 0, "funder does not hold enough of every reward token (see SHORTFALL lines)");

        if (!dry) vm.startBroadcast();
        for (uint256 i = 0; i < rewards.length; i++) {
            Reward memory r = rewards[i];
            require(r.rarity <= 2 && r.capsules > 0 && r.capsules <= type(uint32).max, "bad reward entry");
            require(r.amountPerPull >= 10 ** (IERC20Metadata(r.token).decimals() / 2), string.concat("implausibly small amountPerPull for ", r.symbol));
            uint256 id = type(uint256).max;
            for (uint256 j = 0; j < existing.length; j++) {
                if (address(existing[j].token) == r.token && existing[j].rarity == r.rarity && existing[j].amountPerPull == r.amountPerPull) {
                    id = j;
                    break;
                }
            }
            if (dry) {
                console2.log(r.symbol, id == type(uint256).max ? "would list + fund" : "would top up", r.capsules);
                continue;
            }
            if (id == type(uint256).max) {
                id = machine.listReward(IERC20(r.token), uint8(r.rarity), uint128(r.amountPerPull));
            }
            if (listOnly) {
                console2.log(r.symbol, "listed as reward", id);
                continue;
            }
            IERC20(r.token).approve(address(machine), r.amountPerPull * r.capsules);
            machine.addInventory(id, uint32(r.capsules));
            console2.log(r.symbol, id, r.capsules);
        }
        if (!dry) vm.stopBroadcast();

        if (!dry) {
            console2.log("tier capsules common/rare/legendary:", machine.tierCapsules(0), machine.tierCapsules(1));
            console2.log("                                     ", machine.tierCapsules(2));
        }
    }
}
