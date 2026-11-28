// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IRandomnessConsumer, IRandomnessProvider} from "./interfaces/IRandomness.sol";

/// @title  LycheeMachine — a pre-funded onchain capsule machine
/// @notice NOT AUDITED. Paid pulls are disabled at deployment and must stay disabled
///         until an independent audit, an acceptable randomness source and legal review
///         are complete. See SECURITY.md and ARCHITECTURE.md.
///
/// Design invariants
///  1. Rewards come only from pre-funded inventory, never from players' payments.
///  2. A pull is accepted only if, for EVERY rarity tier, the remaining capsules exceed the
///     number of unresolved pulls — so every pending pull can always be settled at the
///     odds that were published when it was requested.
///  3. Odds are snapshotted per pull; configuration changes never affect unresolved pulls.
///  4. Payments are escrowed until settlement; an unresolved pull can be refunded in full
///     after `settlementTimeout`.
///  5. Settled rewards become claimable balances (pull pattern), so a hostile or paused
///     token cannot block settlement of other pulls.
contract LycheeMachine is AccessControl, Pausable, ReentrancyGuard, IRandomnessConsumer {
    using SafeERC20 for IERC20;

    bytes32 public constant OPERATOR_ROLE = keccak256("OPERATOR_ROLE");
    /// @notice Automation key: may only top up existing rewards and sweep proceeds to `treasury`.
    ///         It cannot list tokens, withdraw inventory, change odds, pause or move escrow.
    bytes32 public constant RESTOCKER_ROLE = keccak256("RESTOCKER_ROLE");
    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");

    uint8 public constant COMMON = 0;
    uint8 public constant RARE = 1;
    uint8 public constant LEGENDARY = 2;
    uint16 public constant BPS = 10_000;
    uint256 public constant MAX_REWARDS_PER_TIER = 64;

    enum Status {
        None,
        Pending,
        Settled,
        Refunded
    }

    struct Reward {
        IERC20 token;
        uint8 rarity;
        bool active;
        uint32 capsules; // unclaimed-by-outcome capsules still available
        uint128 amountPerPull;
    }

    struct Pull {
        address player;
        Status status;
        uint8 rarity;
        uint32 configVersion;
        uint64 requestedAt;
        uint16 legendaryBps;
        uint16 rareBps;
        uint96 paid;
        uint256 rewardId;
    }

    // ---------------- configuration ----------------
    IRandomnessProvider public randomness;
    uint96 public price; // native HYPE, wei
    uint16 public legendaryBps;
    uint16 public rareBps; // common = BPS - legendary - rare
    uint32 public configVersion;
    uint64 public settlementTimeout;
    bool public paidPullsEnabled;

    // ---------------- state ----------------
    Reward[] internal _rewards;
    uint256[][3] internal _tierRewards;
    uint32[3] public tierCapsules;
    mapping(address token => bool) public tokenListed;

    mapping(uint256 => Pull) public pulls;
    uint256 public nextPullId = 1;
    uint32 public pendingPulls;

    uint256 public escrowed; // payments of unresolved pulls
    uint256 public proceeds; // payments of settled pulls, withdrawable by admin

    mapping(address player => mapping(address token => uint256)) public claimable;
    mapping(address token => uint256) public owed; // settled but unclaimed liabilities
    mapping(address => bool) internal _seenPlayer;

    uint64 public totalRequested;
    uint64 public totalSettled;
    uint64 public uniquePlayers;

    // ---------------- events ----------------
    event ConfigUpdated(uint32 indexed configVersion, uint96 price, uint16 legendaryBps, uint16 rareBps, uint64 settlementTimeout, address randomness);
    event PaidPullsToggled(bool enabled);
    event RewardListed(uint256 indexed rewardId, address indexed token, uint8 rarity, uint128 amountPerPull);
    event InventoryAdded(uint256 indexed rewardId, uint32 capsules, uint256 amount);
    event InventoryWithdrawn(uint256 indexed rewardId, uint32 capsules, uint256 amount, address to);
    event RewardActiveSet(uint256 indexed rewardId, bool active);
    event PullRequested(uint256 indexed pullId, address indexed player, uint256 price, uint32 configVersion, bytes32 userSeed);
    event PullSettled(uint256 indexed pullId, address indexed player, uint256 indexed rewardId, address token, uint256 amount, uint8 rarity, bytes32 randomness);
    event PullRefunded(uint256 indexed pullId, address indexed player, uint256 amount);
    event RewardClaimed(address indexed player, address indexed token, uint256 amount);
    event ProceedsWithdrawn(address indexed to, uint256 amount);
    event TreasurySet(address indexed treasury);

    // ---------------- errors ----------------
    error PaidPullsDisabled();
    error WrongPayment();
    error TierUnderfunded(uint8 rarity);
    error NotRandomnessProvider();
    error BadStatus();
    error NotRefundableYet();
    error InvalidConfig();
    error UnsupportedToken();
    error NotFound();
    error TooManyRewards();
    error InsufficientCapsules();
    error NothingToClaim();
    error TransferFailed();
    error NoTreasury();

    constructor(address admin, IRandomnessProvider provider, uint96 price_, uint16 legendaryBps_, uint16 rareBps_, uint64 timeout_) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(OPERATOR_ROLE, admin);
        _grantRole(PAUSER_ROLE, admin);
        _setConfig(provider, price_, legendaryBps_, rareBps_, timeout_);
    }

    // =====================================================================
    // Player actions
    // =====================================================================

    /// @notice Pay `price` to request one capsule. The outcome is decided later by the
    ///         randomness provider; the player's `userSeed` is mixed into the request.
    function pull(bytes32 userSeed) external payable whenNotPaused nonReentrant returns (uint256 pullId) {
        if (!paidPullsEnabled) revert PaidPullsDisabled();
        if (msg.value != price) revert WrongPayment();
        // Invariant 2: every tier must be able to absorb every unresolved pull plus this one.
        for (uint8 r = 0; r < 3; r++) {
            if (tierCapsules[r] <= pendingPulls) revert TierUnderfunded(r);
        }

        pullId = nextPullId++;
        pulls[pullId] = Pull({
            player: msg.sender,
            status: Status.Pending,
            rarity: 0,
            configVersion: configVersion,
            requestedAt: uint64(block.timestamp),
            legendaryBps: legendaryBps,
            rareBps: rareBps,
            paid: uint96(msg.value),
            rewardId: type(uint256).max
        });
        pendingPulls++;
        totalRequested++;
        escrowed += msg.value;
        if (!_seenPlayer[msg.sender]) {
            _seenPlayer[msg.sender] = true;
            uniquePlayers++;
        }

        emit PullRequested(pullId, msg.sender, msg.value, configVersion, userSeed);
        randomness.requestRandomness(pullId, userSeed);
    }

    /// @notice Refund an unresolved pull after the settlement timeout. Anyone may call;
    ///         funds always go to the player.
    function refund(uint256 pullId) external nonReentrant {
        Pull storage p = pulls[pullId];
        if (p.status != Status.Pending) revert BadStatus();
        if (block.timestamp < p.requestedAt + settlementTimeout) revert NotRefundableYet();
        p.status = Status.Refunded;
        pendingPulls--;
        escrowed -= p.paid;
        emit PullRefunded(pullId, p.player, p.paid);
        (bool ok,) = p.player.call{value: p.paid}("");
        if (!ok) revert TransferFailed();
    }

    /// @notice Withdraw settled rewards for `token`. Works while paused — rewards belong to players.
    function claim(address token) external nonReentrant {
        uint256 amount = claimable[msg.sender][token];
        if (amount == 0) revert NothingToClaim();
        claimable[msg.sender][token] = 0;
        owed[token] -= amount;
        IERC20(token).safeTransfer(msg.sender, amount);
        emit RewardClaimed(msg.sender, token, amount);
    }

    // =====================================================================
    // Randomness callback
    // =====================================================================

    function fulfillRandomness(uint256 pullId, bytes32 rand) external nonReentrant {
        if (msg.sender != address(randomness)) revert NotRandomnessProvider();
        Pull storage p = pulls[pullId];
        if (p.status != Status.Pending) revert BadStatus(); // also blocks duplicates and late fulfils after refund

        uint8 rarity = _rarityFor(rand, pullId, p.legendaryBps, p.rareBps);
        uint256 rewardId = _selectReward(rarity, rand, pullId);

        Reward storage w = _rewards[rewardId];
        w.capsules--;
        tierCapsules[rarity]--;
        p.status = Status.Settled;
        p.rarity = rarity;
        p.rewardId = rewardId;
        pendingPulls--;
        totalSettled++;
        escrowed -= p.paid;
        proceeds += p.paid;

        address token = address(w.token);
        claimable[p.player][token] += w.amountPerPull;
        owed[token] += w.amountPerPull;

        emit PullSettled(pullId, p.player, rewardId, token, w.amountPerPull, rarity, rand);
    }

    // =====================================================================
    // Operator: inventory
    // =====================================================================

    function listReward(IERC20 token, uint8 rarity, uint128 amountPerPull) external onlyRole(OPERATOR_ROLE) returns (uint256 id) {
        if (rarity > LEGENDARY || amountPerPull == 0 || address(token) == address(0)) revert InvalidConfig();
        if (_tierRewards[rarity].length >= MAX_REWARDS_PER_TIER) revert TooManyRewards();
        id = _rewards.length;
        _rewards.push(Reward({token: token, rarity: rarity, active: true, capsules: 0, amountPerPull: amountPerPull}));
        _tierRewards[rarity].push(id);
        tokenListed[address(token)] = true;
        emit RewardListed(id, address(token), rarity, amountPerPull);
    }

    /// @notice Fund `capsules` capsules of a reward. Rejects fee-on-transfer / rebasing-down
    ///         tokens by requiring the exact amount to arrive.
    function addInventory(uint256 rewardId, uint32 capsules) external nonReentrant {
        if (!hasRole(OPERATOR_ROLE, msg.sender) && !hasRole(RESTOCKER_ROLE, msg.sender)) {
            revert AccessControlUnauthorizedAccount(msg.sender, RESTOCKER_ROLE);
        }
        Reward storage w = _reward(rewardId);
        uint256 amount = uint256(w.amountPerPull) * capsules;
        uint256 before = w.token.balanceOf(address(this));
        w.token.safeTransferFrom(msg.sender, address(this), amount);
        if (w.token.balanceOf(address(this)) - before != amount) revert UnsupportedToken();
        w.capsules += capsules;
        if (w.active) tierCapsules[w.rarity] += capsules;
        emit InventoryAdded(rewardId, capsules, amount);
    }

    /// @notice Withdraw unreserved capsules. Cannot reduce any tier below what unresolved pulls need.
    function withdrawInventory(uint256 rewardId, uint32 capsules, address to) external onlyRole(OPERATOR_ROLE) nonReentrant {
        Reward storage w = _reward(rewardId);
        if (capsules > w.capsules) revert InsufficientCapsules();
        if (w.active) {
            if (tierCapsules[w.rarity] - capsules < pendingPulls) revert TierUnderfunded(w.rarity);
            tierCapsules[w.rarity] -= capsules;
        }
        w.capsules -= capsules;
        uint256 amount = uint256(w.amountPerPull) * capsules;
        w.token.safeTransfer(to, amount);
        emit InventoryWithdrawn(rewardId, capsules, amount, to);
    }

    function setRewardActive(uint256 rewardId, bool active) external onlyRole(OPERATOR_ROLE) {
        Reward storage w = _reward(rewardId);
        if (w.active == active) return;
        if (active) {
            tierCapsules[w.rarity] += w.capsules;
        } else {
            if (tierCapsules[w.rarity] - w.capsules < pendingPulls) revert TierUnderfunded(w.rarity);
            tierCapsules[w.rarity] -= w.capsules;
        }
        w.active = active;
        emit RewardActiveSet(rewardId, active);
    }

    // =====================================================================
    // Admin
    // =====================================================================

    function setConfig(IRandomnessProvider provider, uint96 price_, uint16 legendaryBps_, uint16 rareBps_, uint64 timeout_) external onlyRole(DEFAULT_ADMIN_ROLE) {
        // Changing the randomness source with pulls in flight would orphan them.
        if (address(provider) != address(randomness) && pendingPulls != 0) revert InvalidConfig();
        _setConfig(provider, price_, legendaryBps_, rareBps_, timeout_);
    }

    function setPaidPullsEnabled(bool enabled) external onlyRole(DEFAULT_ADMIN_ROLE) {
        paidPullsEnabled = enabled;
        emit PaidPullsToggled(enabled);
    }

    /// @notice Where `sweepProceeds` pays. Set by the admin; the restocker cannot redirect it.
    address public treasury;

    function setTreasury(address treasury_) external onlyRole(DEFAULT_ADMIN_ROLE) {
        treasury = treasury_;
        emit TreasurySet(treasury_);
    }

    /// @notice Automation path: move settled-pull proceeds (never escrow) to the fixed treasury.
    function sweepProceeds(uint256 amount) external onlyRole(RESTOCKER_ROLE) nonReentrant {
        address to = treasury;
        if (to == address(0)) revert NoTreasury();
        if (amount > proceeds) revert InvalidConfig();
        proceeds -= amount;
        emit ProceedsWithdrawn(to, amount);
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }

    function withdrawProceeds(address payable to, uint256 amount) external onlyRole(DEFAULT_ADMIN_ROLE) nonReentrant {
        if (amount > proceeds) revert InvalidConfig();
        proceeds -= amount;
        emit ProceedsWithdrawn(to, amount);
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }

    function pause() external onlyRole(PAUSER_ROLE) {
        _pause();
    }

    function unpause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _unpause();
    }

    // =====================================================================
    // Views
    // =====================================================================

    function stats() external view returns (uint64 requested, uint64 settled, uint64 players, uint32 activeRewards, uint32 pending) {
        uint32 n;
        for (uint256 i = 0; i < _rewards.length; i++) {
            if (_rewards[i].active && _rewards[i].capsules > 0) n++;
        }
        return (totalRequested, totalSettled, uniquePlayers, n, pendingPulls);
    }

    function rewardCount() external view returns (uint256) {
        return _rewards.length;
    }

    function getReward(uint256 id) external view returns (Reward memory) {
        return _reward(id);
    }

    function getRewards() external view returns (Reward[] memory) {
        return _rewards;
    }

    function tierRewardIds(uint8 rarity) external view returns (uint256[] memory) {
        return _tierRewards[rarity];
    }

    /// @notice True when a paid pull would currently be accepted.
    function isOpen() external view returns (bool) {
        if (paused() || !paidPullsEnabled) return false;
        for (uint8 r = 0; r < 3; r++) if (tierCapsules[r] <= pendingPulls) return false;
        return true;
    }

    // =====================================================================
    // Internal
    // =====================================================================

    function _rarityFor(bytes32 rand, uint256 pullId, uint16 legBps, uint16 rareBps_) internal pure returns (uint8) {
        uint256 roll = uint256(keccak256(abi.encode(rand, pullId, "rarity"))) % BPS;
        if (roll < legBps) return LEGENDARY;
        if (roll < uint256(legBps) + rareBps_) return RARE;
        return COMMON;
    }

    /// @dev Uniform over rewards in the tier that still have capsules. Invariant 2 guarantees ≥ 1.
    function _selectReward(uint8 rarity, bytes32 rand, uint256 pullId) internal view returns (uint256) {
        uint256[] storage ids = _tierRewards[rarity];
        uint256 available;
        for (uint256 i = 0; i < ids.length; i++) {
            Reward storage rw = _rewards[ids[i]];
            if (rw.active && rw.capsules > 0) available++;
        }
        uint256 pick = uint256(keccak256(abi.encode(rand, pullId, "token"))) % available;
        for (uint256 i = 0; i < ids.length; i++) {
            Reward storage rw = _rewards[ids[i]];
            if (rw.active && rw.capsules > 0) {
                if (pick == 0) return ids[i];
                pick--;
            }
        }
        revert NotFound();
    }

    function _reward(uint256 id) internal view returns (Reward storage) {
        if (id >= _rewards.length) revert NotFound();
        return _rewards[id];
    }

    function _setConfig(IRandomnessProvider provider, uint96 price_, uint16 legendaryBps_, uint16 rareBps_, uint64 timeout_) internal {
        if (address(provider) == address(0) || uint256(legendaryBps_) + rareBps_ > BPS || timeout_ < 5 minutes || timeout_ > 7 days) {
            revert InvalidConfig();
        }
        randomness = provider;
        price = price_;
        legendaryBps = legendaryBps_;
        rareBps = rareBps_;
        settlementTimeout = timeout_;
        configVersion++;
        emit ConfigUpdated(configVersion, price_, legendaryBps_, rareBps_, timeout_, address(provider));
    }

    /// @dev Native HYPE is accepted only via `pull`.
    receive() external payable {
        revert WrongPayment();
    }
}
