// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {IRandomnessConsumer, IRandomnessProvider} from "./interfaces/IRandomness.sol";

/// @title  HashChainRandomness — operator commit-reveal randomness (REFERENCE / TESTNET ONLY)
/// @notice Elysium has no documented VRF (checked 2026-11-27), so this is the reference
///         provider used for local and testnet operation. It is NOT sufficient for paid
///         mainnet pulls on its own. Trust assumptions (see ARCHITECTURE.md §Randomness):
///
///   + The operator pre-commits to a hash chain (head = keccak^N(secret)). Seeds are
///     revealed in strict request order, so the operator cannot choose which seed a pull gets.
///   + The player contributes `userSeed`, unknown to the operator before the request lands.
///   - The operator can WITHHOLD a reveal. The machine then refunds the player in full after
///     its timeout, but selective withholding still biases outcomes against players.
///   - The operator knows future seeds; if it can observe a pending request before inclusion
///     it could insert its own pulls ahead to steer which seed a request receives.
///   - Elysium has a single sequencer; ordering is trusted to it.
///
///   randomness = keccak256(abi.encode(seed, userSeed, pullId))
contract HashChainRandomness is IRandomnessProvider, AccessControl {
    bytes32 public constant OPERATOR_ROLE = keccak256("OPERATOR_ROLE");
    /// @notice Gas forwarded to the machine's callback. Covers the worst case of 64 rewards
    ///         per tier with headroom. A reveal sent with less available gas reverts instead of
    ///         letting the callback run out of gas inside try/catch (EIP-150 63/64 rule) —
    ///         which would otherwise burn the seed and leave the pull to time out.
    uint256 public constant CALLBACK_GAS = 1_000_000;

    struct Request {
        uint256 pullId;
        bytes32 userSeed;
        uint64 requestedAt;
    }

    IRandomnessConsumer public machine;
    bytes32 public head; // keccak256(nextSeed) must equal head
    uint256 public nextIndex; // next request slot
    uint256 public nextToReveal; // next slot to be revealed (FIFO)
    mapping(uint256 index => Request) public requests;

    event MachineSet(address machine);
    event ChainCommitted(bytes32 head);
    event RandomnessRequested(uint256 indexed index, uint256 indexed pullId, bytes32 userSeed);
    event SeedRevealed(uint256 indexed index, uint256 indexed pullId, bytes32 seed, bytes32 randomness, bool delivered);

    error OnlyMachine();
    error MachineAlreadySet();
    error WrongSeed();
    error NothingToReveal();
    error PendingRequests();
    error InsufficientGas();

    constructor(address admin, bytes32 head_) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(OPERATOR_ROLE, admin);
        head = head_;
        emit ChainCommitted(head_);
    }

    function setMachine(IRandomnessConsumer m) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (address(machine) != address(0)) revert MachineAlreadySet();
        machine = m;
        emit MachineSet(address(m));
    }

    function requestRandomness(uint256 pullId, bytes32 userSeed) external {
        if (msg.sender != address(machine)) revert OnlyMachine();
        uint256 idx = nextIndex++;
        requests[idx] = Request({pullId: pullId, userSeed: userSeed, requestedAt: uint64(block.timestamp)});
        emit RandomnessRequested(idx, pullId, userSeed);
    }

    /// @notice Reveal the next seed in the chain for the oldest unrevealed request.
    ///         Delivery failure (e.g. the pull was already refunded) does not block the chain.
    function reveal(bytes32 seed) external onlyRole(OPERATOR_ROLE) {
        if (nextToReveal >= nextIndex) revert NothingToReveal();
        if (keccak256(abi.encodePacked(seed)) != head) revert WrongSeed();
        uint256 idx = nextToReveal++;
        head = seed;
        Request memory r = requests[idx];
        bytes32 rand = keccak256(abi.encode(seed, r.userSeed, r.pullId));
        bool delivered;
        if (gasleft() < (CALLBACK_GAS * 64) / 63 + 10_000) revert InsufficientGas();
        try machine.fulfillRandomness{gas: CALLBACK_GAS}(r.pullId, rand) {
            delivered = true;
        } catch {
            delivered = false;
        }
        emit SeedRevealed(idx, r.pullId, seed, rand, delivered);
    }

    /// @notice Commit a fresh chain once the current one is exhausted and nothing is pending.
    function commitChain(bytes32 newHead) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (nextToReveal != nextIndex) revert PendingRequests();
        head = newHead;
        emit ChainCommitted(newHead);
    }

    function pendingRequests() external view returns (uint256) {
        return nextIndex - nextToReveal;
    }
}
