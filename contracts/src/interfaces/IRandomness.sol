// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice A randomness source the machine can request from. Implementations must
///         call back `IRandomnessConsumer.fulfillRandomness` exactly once per request.
interface IRandomnessProvider {
    /// @param pullId    the machine's pull identifier (used as the request key)
    /// @param userSeed  entropy contributed by the player at request time
    function requestRandomness(uint256 pullId, bytes32 userSeed) external;
}

interface IRandomnessConsumer {
    function fulfillRandomness(uint256 pullId, bytes32 randomness) external;
}
