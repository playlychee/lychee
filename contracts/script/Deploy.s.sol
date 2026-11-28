// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {LycheeMachine} from "../src/LycheeMachine.sol";
import {HashChainRandomness} from "../src/HashChainRandomness.sol";

contract DemoToken is ERC20 {
    constructor(string memory n, string memory s, address to) ERC20(n, s) {
        _mint(to, 1_000_000_000e18);
    }
}

/// @notice Deploys HashChainRandomness + LycheeMachine. Paid pulls are NEVER enabled here.
///
///   Local (anvil, chain 31337) — also deploys and funds three mock tokens:
///     forge script contracts/script/Deploy.s.sol --rpc-url local --broadcast
///
///   Testnet (99801):
///     CHAIN_HEAD=0x… forge script contracts/script/Deploy.s.sol --rpc-url elysium_testnet --broadcast --account <keystore>
///
///   Mainnet (99901) refuses to run unless LYCHEE_ALLOW_MAINNET=I_UNDERSTAND is set, which
///   requires explicit authorisation (see DEPLOYMENT.md). Never pass private keys on the CLI;
///   use an encrypted keystore (`cast wallet import`) or a hardware wallet.
contract Deploy is Script {
    function run() external {
        if (block.chainid == 99901) {
            require(
                keccak256(bytes(vm.envOr("LYCHEE_ALLOW_MAINNET", string("")))) == keccak256("I_UNDERSTAND"),
                "mainnet deployment requires explicit authorisation"
            );
        }

        uint96 price = uint96(vm.envOr("PULL_PRICE_WEI", uint256(0.01 ether)));
        uint64 timeout = uint64(vm.envOr("SETTLEMENT_TIMEOUT", uint256(1 hours)));
        bytes32 head = vm.envOr("CHAIN_HEAD", bytes32(0));
        if (head == bytes32(0)) {
            require(block.chainid == 31337, "CHAIN_HEAD required outside local");
            // Local only: a throwaway chain from a fixed secret. Never use outside anvil.
            bytes32 s = keccak256("lychee-local-only");
            for (uint256 i = 0; i < 1000; i++) s = keccak256(abi.encodePacked(s));
            head = s;
        }

        vm.startBroadcast();
        address admin = msg.sender;
        HashChainRandomness rng = new HashChainRandomness(admin, head);
        LycheeMachine machine = new LycheeMachine(admin, rng, price, 500, 2500, timeout);
        rng.setMachine(machine);

        // Automation key: may only top up rewards and sweep proceeds to itself as treasury.
        address restocker = vm.envOr("RESTOCKER_ADDRESS", address(0));
        if (restocker != address(0)) {
            machine.grantRole(machine.RESTOCKER_ROLE(), restocker);
            machine.setTreasury(restocker);
            console2.log("Restocker / treasury", restocker);
        }

        // Dedicated reveal signer: it gets OPERATOR_ROLE on the randomness contract only.
        address revealer = vm.envOr("REVEALER_ADDRESS", address(0));
        if (revealer != address(0)) {
            rng.grantRole(rng.OPERATOR_ROLE(), revealer);
            rng.renounceRole(rng.OPERATOR_ROLE(), admin);
            console2.log("Revealer", revealer);
        }

        if (block.chainid == 31337) {
            string[3] memory names = ["Demo Common", "Demo Rare", "Demo Legendary"];
            string[3] memory syms = ["DCOM", "DRARE", "DLEG"];
            uint128[3] memory amts = [uint128(1_000e18), uint128(3_000e18), uint128(10_000e18)];
            uint32[3] memory caps = [uint32(200), uint32(60), uint32(12)];
            for (uint8 r = 0; r < 3; r++) {
                DemoToken t = new DemoToken(names[r], syms[r], admin);
                uint256 id = machine.listReward(t, r, amts[r]);
                t.approve(address(machine), type(uint256).max);
                machine.addInventory(id, caps[r]);
                console2.log(syms[r], address(t));
            }
        }
        vm.stopBroadcast();

        console2.log("HashChainRandomness", address(rng));
        console2.log("LycheeMachine", address(machine));
        console2.log("Deploy block", block.number);
        console2.log("Paid pulls enabled:", machine.paidPullsEnabled());
    }
}
