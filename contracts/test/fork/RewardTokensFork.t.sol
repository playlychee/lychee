// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test, console2} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {LycheeMachine} from "../../src/LycheeMachine.sol";
import {IRandomnessProvider} from "../../src/interfaces/IRandomness.sol";

contract NullRandomness is IRandomnessProvider {
    function requestRandomness(uint256, bytes32) external {}
}

/// Runs every reward token through the real machine on a fork of Elysium mainnet:
/// transfer in via addInventory (exact-amount check) and out via withdrawInventory.
///
///   ELYSIUM_FORK_RPC=https://rpc.elysium.kinetiq.xyz forge test --match-contract RewardTokensFork -vv
///
/// Skipped when ELYSIUM_FORK_RPC is unset. Holders come from contracts/script/fork-holders.json.
contract RewardTokensFork is Test {
    address constant POOL_MANAGER = 0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1;

    struct Reward {
        uint256 amountPerPull;
        uint256 capsules;
        uint256 rarity;
        string symbol;
        address token;
    }

    struct Holder {
        address holder;
        address token;
    }

    function test_everyRewardTokenTransfersExactly() public {
        string memory rpc = vm.envOr("ELYSIUM_FORK_RPC", string(""));
        if (bytes(rpc).length == 0) {
            vm.skip(true);
            return;
        }
        vm.createSelectFork(rpc);
        assertEq(block.chainid, 99901);

        Reward[] memory rewards = abi.decode(vm.parseJson(vm.readFile("contracts/script/rewards.json"), ".rewards"), (Reward[]));
        Holder[] memory holders = abi.decode(vm.parseJson(vm.readFile("contracts/script/fork-holders.json"), ".holders"), (Holder[]));

        LycheeMachine machine = new LycheeMachine(address(this), new NullRandomness(), 0.03 ether, 500, 2500, 1 hours);
        uint256 failures;
        for (uint256 i = 0; i < rewards.length; i++) {
            Reward memory r = rewards[i];
            address holder;
            for (uint256 j = 0; j < holders.length; j++) if (holders[j].token == r.token) holder = holders[j].holder;
            require(holder != address(0), string.concat("no holder for ", r.symbol));

            uint256 amount = r.amountPerPull * 2;
            // Holders move tokens; the Uniswap v4 PoolManager holds every pooled token.
            if (IERC20(r.token).balanceOf(holder) < amount) holder = POOL_MANAGER;
            vm.prank(holder);
            IERC20(r.token).transfer(address(this), amount);
            uint256 got = IERC20(r.token).balanceOf(address(this));
            if (got != amount) console2.log("  plain transfer short:", r.symbol, amount - got);

            uint256 id = machine.listReward(IERC20(r.token), uint8(r.rarity), uint128(r.amountPerPull));
            IERC20(r.token).approve(address(machine), amount);
            try machine.addInventory(id, 2) {
                address sink = makeAddr(string.concat("sink-", r.symbol));
                machine.withdrawInventory(id, 1, sink);
                uint256 out = IERC20(r.token).balanceOf(sink);
                if (out == r.amountPerPull) {
                    console2.log("ok  ", r.symbol);
                } else {
                    console2.log("OUT SHORT", r.symbol, r.amountPerPull - out);
                    failures++;
                }
            } catch (bytes memory reason) {
                console2.log("IN REJECTED", r.symbol);
                console2.logBytes(reason);
                failures++;
            }
        }
        assertEq(failures, 0, "some reward tokens do not transfer exactly");
    }
}
