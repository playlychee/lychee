// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IAccessControl} from "@openzeppelin/contracts/access/IAccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {LycheeMachine} from "../src/LycheeMachine.sol";
import {HashChainRandomness} from "../src/HashChainRandomness.sol";
import {IRandomnessConsumer, IRandomnessProvider} from "../src/interfaces/IRandomness.sol";

contract MockToken is ERC20 {
    constructor(string memory s) ERC20(s, s) {}

    function mint(address to, uint256 amt) external {
        _mint(to, amt);
    }
}

/// Takes a 1% fee on every transfer — must be rejected by addInventory.
contract FeeToken is ERC20 {
    constructor() ERC20("FEE", "FEE") {}

    function mint(address to, uint256 amt) external {
        _mint(to, amt);
    }

    function _update(address from, address to, uint256 value) internal override {
        if (from != address(0) && to != address(0)) {
            uint256 fee = value / 100;
            super._update(from, address(0xdead), fee);
            super._update(from, to, value - fee);
        } else {
            super._update(from, to, value);
        }
    }
}

/// Re-enters `claim` from inside transfer.
contract ReentrantToken is ERC20 {
    LycheeMachine public machine;
    bool public armed;

    constructor() ERC20("RE", "RE") {}

    function mint(address to, uint256 amt) external {
        _mint(to, amt);
    }

    function arm(LycheeMachine m) external {
        machine = m;
        armed = true;
    }

    function _update(address from, address to, uint256 value) internal override {
        super._update(from, to, value);
        if (armed && from == address(machine)) {
            armed = false;
            machine.claim(address(this));
        }
    }
}

/// Test randomness provider: records requests; the test decides the randomness.
contract ManualRandomness is IRandomnessProvider {
    IRandomnessConsumer public machine;
    bytes32 public lastSeed;
    uint256 public lastPull;

    function setMachine(IRandomnessConsumer m) external {
        machine = m;
    }

    function requestRandomness(uint256 pullId, bytes32 userSeed) external {
        lastPull = pullId;
        lastSeed = userSeed;
    }

    function fulfill(uint256 pullId, bytes32 r) external {
        machine.fulfillRandomness(pullId, r);
    }
}

contract LycheeMachineTest is Test {
    LycheeMachine machine;
    ManualRandomness rng;
    MockToken common;
    MockToken rare;
    MockToken legendary;
    address admin = address(0xA11CE);
    address operator = address(0x0B0E);
    address alice = address(0xA1);
    address bob = address(0xB0B);
    uint96 constant PRICE = 0.03 ether;

    function setUp() public {
        rng = new ManualRandomness();
        machine = new LycheeMachine(admin, rng, PRICE, 500, 2500, 1 hours);
        rng.setMachine(machine);
        common = new MockToken("COMMON");
        rare = new MockToken("RARE");
        legendary = new MockToken("LEG");

        vm.startPrank(admin);
        machine.grantRole(machine.OPERATOR_ROLE(), operator);
        vm.stopPrank();

        _listAndFund(common, 0, 1_000e18, 10);
        _listAndFund(rare, 1, 3_000e18, 5);
        _listAndFund(legendary, 2, 10_000e18, 2);

        vm.deal(alice, 10 ether);
        vm.deal(bob, 10 ether);
    }

    function _listAndFund(MockToken t, uint8 rarity, uint128 amt, uint32 caps) internal returns (uint256 id) {
        t.mint(operator, uint256(amt) * caps);
        vm.startPrank(operator);
        id = machine.listReward(t, rarity, amt);
        t.approve(address(machine), type(uint256).max);
        machine.addInventory(id, caps);
        vm.stopPrank();
    }

    function _enable() internal {
        vm.prank(admin);
        machine.setPaidPullsEnabled(true);
    }

    /// Find randomness that lands in `rarity` for `pullId`.
    function _randFor(uint256 pullId, uint8 rarity) internal pure returns (bytes32 r) {
        for (uint256 i = 0; i < 10_000; i++) {
            r = keccak256(abi.encode(i));
            uint256 roll = uint256(keccak256(abi.encode(r, pullId, "rarity"))) % 10_000;
            uint8 got = roll < 500 ? 2 : roll < 3000 ? 1 : 0;
            if (got == rarity) return r;
        }
        revert("no randomness found");
    }

    // ---------------- configuration ----------------

    function test_constructorRejectsBadBands() public {
        vm.expectRevert(LycheeMachine.InvalidConfig.selector);
        new LycheeMachine(admin, rng, PRICE, 6000, 5000, 1 hours);
    }

    function test_constructorRejectsZeroProvider() public {
        vm.expectRevert(LycheeMachine.InvalidConfig.selector);
        new LycheeMachine(admin, IRandomnessProvider(address(0)), PRICE, 500, 2500, 1 hours);
    }

    function test_paidPullsDisabledByDefault() public {
        assertFalse(machine.paidPullsEnabled());
        assertFalse(machine.isOpen());
        vm.prank(alice);
        vm.expectRevert(LycheeMachine.PaidPullsDisabled.selector);
        machine.pull{value: PRICE}(bytes32("seed"));
    }

    function test_onlyAdminCanConfigure() public {
        bytes32 adminRole = machine.DEFAULT_ADMIN_ROLE();
        bytes32 opRole = machine.OPERATOR_ROLE();
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, alice, adminRole));
        machine.setPaidPullsEnabled(true);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, alice, opRole));
        machine.listReward(common, 0, 1);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, alice, adminRole));
        machine.withdrawProceeds(payable(alice), 1);
    }

    // ---------------- funding ----------------

    function test_inventoryAccounting() public view {
        assertEq(machine.tierCapsules(0), 10);
        assertEq(machine.tierCapsules(1), 5);
        assertEq(machine.tierCapsules(2), 2);
        assertEq(common.balanceOf(address(machine)), 10_000e18);
    }

    function test_rejectsFeeOnTransferToken() public {
        FeeToken fee = new FeeToken();
        fee.mint(operator, 1_000e18);
        vm.startPrank(operator);
        uint256 id = machine.listReward(fee, 0, 100e18);
        fee.approve(address(machine), type(uint256).max);
        vm.expectRevert(LycheeMachine.UnsupportedToken.selector);
        machine.addInventory(id, 5);
        vm.stopPrank();
    }

    // ---------------- pulls ----------------

    function test_wrongPaymentReverts() public {
        _enable();
        vm.prank(alice);
        vm.expectRevert(LycheeMachine.WrongPayment.selector);
        machine.pull{value: PRICE - 1}(bytes32("seed"));
    }

    function test_directTransferRejected() public {
        vm.prank(alice);
        (bool ok,) = address(machine).call{value: 1 ether}("");
        assertFalse(ok);
    }

    function test_fullPullSettleClaim() public {
        _enable();
        vm.prank(alice);
        uint256 id = machine.pull{value: PRICE}(bytes32("alice"));
        assertEq(rng.lastPull(), id);
        assertEq(rng.lastSeed(), bytes32("alice"));
        assertEq(machine.escrowed(), PRICE);
        assertEq(machine.pendingPulls(), 1);

        rng.fulfill(id, _randFor(id, 2));
        (, LycheeMachine.Status status, uint8 rarity,,,,,,) = machine.pulls(id);
        assertEq(uint8(status), uint8(LycheeMachine.Status.Settled));
        assertEq(rarity, 2);
        assertEq(machine.tierCapsules(2), 1);
        assertEq(machine.escrowed(), 0);
        assertEq(machine.proceeds(), PRICE);
        assertEq(machine.claimable(alice, address(legendary)), 10_000e18);

        vm.prank(alice);
        machine.claim(address(legendary));
        assertEq(legendary.balanceOf(alice), 10_000e18);
        assertEq(machine.owed(address(legendary)), 0);

        (uint64 req, uint64 settled, uint64 players,, uint32 pending) = machine.stats();
        assertEq(req, 1);
        assertEq(settled, 1);
        assertEq(players, 1);
        assertEq(pending, 0);
    }

    function test_duplicateSettlementBlocked() public {
        _enable();
        vm.prank(alice);
        uint256 id = machine.pull{value: PRICE}(bytes32("x"));
        rng.fulfill(id, _randFor(id, 0));
        vm.expectRevert(LycheeMachine.BadStatus.selector);
        rng.fulfill(id, _randFor(id, 2));
    }

    function test_onlyProviderCanFulfill() public {
        _enable();
        vm.prank(alice);
        uint256 id = machine.pull{value: PRICE}(bytes32("x"));
        vm.prank(alice);
        vm.expectRevert(LycheeMachine.NotRandomnessProvider.selector);
        machine.fulfillRandomness(id, bytes32(uint256(1)));
    }

    function test_unknownPullCannotSettle() public {
        vm.expectRevert(LycheeMachine.BadStatus.selector);
        rng.fulfill(999, bytes32(uint256(1)));
    }

    function test_tierCapacityCoversPendingPulls() public {
        _enable();
        // Legendary has 2 capsules; at most 2 pulls may be in flight.
        vm.startPrank(alice);
        machine.pull{value: PRICE}(bytes32("1"));
        machine.pull{value: PRICE}(bytes32("2"));
        vm.expectRevert(abi.encodeWithSelector(LycheeMachine.TierUnderfunded.selector, uint8(2)));
        machine.pull{value: PRICE}(bytes32("3"));
        vm.stopPrank();
        assertFalse(machine.isOpen());
    }

    function test_everyPendingPullCanSettleEvenInWorstCase() public {
        _enable();
        vm.startPrank(alice);
        uint256 a = machine.pull{value: PRICE}(bytes32("1"));
        uint256 b = machine.pull{value: PRICE}(bytes32("2"));
        vm.stopPrank();
        // Both land in legendary — the smallest tier — and both still settle.
        rng.fulfill(a, _randFor(a, 2));
        rng.fulfill(b, _randFor(b, 2));
        assertEq(machine.tierCapsules(2), 0);
        assertEq(machine.claimable(alice, address(legendary)), 20_000e18);
        // Machine now closed: legendary tier empty.
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(LycheeMachine.TierUnderfunded.selector, uint8(2)));
        machine.pull{value: PRICE}(bytes32("3"));
    }

    function test_configChangeDoesNotAffectPendingOdds() public {
        _enable();
        vm.prank(alice);
        uint256 id = machine.pull{value: PRICE}(bytes32("x"));
        bytes32 r = _randFor(id, 2); // legendary under 5%
        // Admin removes legendary odds entirely; the pending pull keeps its snapshot.
        vm.prank(admin);
        machine.setConfig(rng, PRICE, 0, 2500, 1 hours);
        rng.fulfill(id, r);
        (,, uint8 rarity,,,,,,) = machine.pulls(id);
        assertEq(rarity, 2);
    }

    function test_cannotSwapProviderWithPendingPulls() public {
        _enable();
        vm.prank(alice);
        machine.pull{value: PRICE}(bytes32("x"));
        ManualRandomness other = new ManualRandomness();
        vm.prank(admin);
        vm.expectRevert(LycheeMachine.InvalidConfig.selector);
        machine.setConfig(other, PRICE, 500, 2500, 1 hours);
    }

    // ---------------- refunds ----------------

    function test_refundAfterTimeoutAndLateFulfillBlocked() public {
        _enable();
        vm.prank(alice);
        uint256 id = machine.pull{value: PRICE}(bytes32("x"));
        vm.expectRevert(LycheeMachine.NotRefundableYet.selector);
        machine.refund(id);

        vm.warp(block.timestamp + 1 hours);
        uint256 before = alice.balance;
        vm.prank(bob); // anyone can trigger; funds go to the player
        machine.refund(id);
        assertEq(alice.balance, before + PRICE);
        assertEq(machine.escrowed(), 0);
        assertEq(machine.pendingPulls(), 0);

        vm.expectRevert(LycheeMachine.BadStatus.selector);
        rng.fulfill(id, _randFor(id, 2));
        vm.expectRevert(LycheeMachine.BadStatus.selector);
        machine.refund(id);
    }

    // ---------------- treasury ----------------

    function test_proceedsExcludeEscrow() public {
        _enable();
        vm.prank(alice);
        machine.pull{value: PRICE}(bytes32("x"));
        vm.prank(admin);
        vm.expectRevert(LycheeMachine.InvalidConfig.selector);
        machine.withdrawProceeds(payable(admin), PRICE);
    }

    function test_withdrawInventoryRespectsPending() public {
        _enable();
        vm.prank(alice);
        machine.pull{value: PRICE}(bytes32("x"));
        // legendary has 2 capsules and 1 pending pull: only 1 may be withdrawn.
        vm.startPrank(operator);
        vm.expectRevert(abi.encodeWithSelector(LycheeMachine.TierUnderfunded.selector, uint8(2)));
        machine.withdrawInventory(2, 2, operator);
        machine.withdrawInventory(2, 1, operator);
        vm.stopPrank();
        assertEq(legendary.balanceOf(operator), 10_000e18);
    }

    function test_deactivateRespectsPending() public {
        _enable();
        vm.prank(alice);
        machine.pull{value: PRICE}(bytes32("x"));
        vm.prank(operator);
        vm.expectRevert(abi.encodeWithSelector(LycheeMachine.TierUnderfunded.selector, uint8(2)));
        machine.setRewardActive(2, false);
    }

    // ---------------- restocker ----------------

    function test_restockerCanOnlyTopUpAndSweepToTreasury() public {
        address bot = address(0xB07);
        address treasury = address(0x7EA5);
        vm.startPrank(admin);
        machine.grantRole(machine.RESTOCKER_ROLE(), bot);
        machine.setTreasury(treasury);
        vm.stopPrank();

        // top up an existing reward
        common.mint(bot, 1_000e18);
        vm.startPrank(bot);
        common.approve(address(machine), type(uint256).max);
        machine.addInventory(0, 1);
        vm.stopPrank();
        assertEq(machine.tierCapsules(0), 11);

        // everything else is off limits
        vm.startPrank(bot);
        vm.expectRevert();
        machine.withdrawInventory(0, 1, bot);
        vm.expectRevert();
        machine.listReward(common, 0, 1);
        vm.expectRevert();
        machine.setRewardActive(0, false);
        vm.expectRevert();
        machine.setPaidPullsEnabled(true);
        vm.expectRevert();
        machine.withdrawProceeds(payable(bot), 1);
        vm.expectRevert();
        machine.setTreasury(bot);
        vm.expectRevert();
        machine.pause();
        vm.stopPrank();

        // sweep: proceeds only, always to the treasury
        _enable();
        vm.prank(alice);
        uint256 a = machine.pull{value: PRICE}(bytes32("a"));
        rng.fulfill(a, _randFor(a, 0));
        vm.prank(alice);
        machine.pull{value: PRICE}(bytes32("b")); // pending: stays in escrow
        vm.prank(bot);
        vm.expectRevert(LycheeMachine.InvalidConfig.selector);
        machine.sweepProceeds(PRICE * 2);
        vm.prank(bot);
        machine.sweepProceeds(PRICE);
        assertEq(treasury.balance, PRICE);
        assertEq(machine.escrowed(), PRICE);
        assertEq(machine.proceeds(), 0);
    }

    function test_sweepNeedsTreasury() public {
        vm.startPrank(admin);
        machine.grantRole(machine.RESTOCKER_ROLE(), address(0xB07));
        vm.stopPrank();
        vm.prank(address(0xB07));
        vm.expectRevert(LycheeMachine.NoTreasury.selector);
        machine.sweepProceeds(0);
    }

    // ---------------- emergency ----------------

    function test_pauseBlocksPullsButNotClaimsOrRefunds() public {
        _enable();
        vm.prank(alice);
        uint256 id = machine.pull{value: PRICE}(bytes32("x"));
        rng.fulfill(id, _randFor(id, 0));
        vm.prank(alice);
        uint256 id2 = machine.pull{value: PRICE}(bytes32("y"));

        vm.prank(admin);
        machine.pause();
        vm.prank(bob);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        machine.pull{value: PRICE}(bytes32("z"));

        vm.prank(alice);
        machine.claim(address(common));
        assertEq(common.balanceOf(alice), 1_000e18);

        vm.warp(block.timestamp + 1 hours);
        machine.refund(id2);
    }

    function test_onlyAdminUnpauses() public {
        vm.prank(admin);
        machine.pause();
        vm.prank(operator);
        vm.expectRevert();
        machine.unpause();
    }

    // ---------------- hostile tokens ----------------

    function test_reentrantClaimBlocked() public {
        ReentrantToken re = new ReentrantToken();
        re.mint(operator, 100e18 * 50);
        vm.startPrank(operator);
        // Replace common tier contents with the hostile token only.
        machine.setRewardActive(0, false);
        uint256 rid = machine.listReward(re, 0, 100e18);
        re.approve(address(machine), type(uint256).max);
        machine.addInventory(rid, 50);
        vm.stopPrank();
        _enable();
        vm.prank(alice);
        uint256 id = machine.pull{value: PRICE}(bytes32("x"));
        rng.fulfill(id, _randFor(id, 0));
        re.arm(machine);
        vm.prank(alice);
        vm.expectRevert(); // ReentrancyGuardReentrantCall bubbles through SafeERC20
        machine.claim(address(re));
    }

    function test_nothingToClaim() public {
        vm.prank(alice);
        vm.expectRevert(LycheeMachine.NothingToClaim.selector);
        machine.claim(address(common));
    }

    // ---------------- fuzz ----------------

    /// Over many settlements, accounting stays consistent: balance == inventory + owed.
    function testFuzz_accountingInvariant(bytes32 seed, uint8 n) public {
        n = uint8(bound(n, 1, 15));
        _enable();
        for (uint256 i = 0; i < n; i++) {
            if (!machine.isOpen()) break;
            vm.prank(alice);
            uint256 id = machine.pull{value: PRICE}(seed);
            rng.fulfill(id, keccak256(abi.encode(seed, i)));
        }
        MockToken[3] memory toks = [common, rare, legendary];
        for (uint256 r = 0; r < 3; r++) {
            LycheeMachine.Reward memory w = machine.getReward(r);
            assertEq(toks[r].balanceOf(address(machine)), uint256(w.capsules) * w.amountPerPull + machine.owed(address(toks[r])));
        }
        assertEq(address(machine).balance, machine.escrowed() + machine.proceeds());
    }
}

contract HashChainRandomnessTest is Test {
    HashChainRandomness rng;
    LycheeMachine machine;
    MockToken t0;
    MockToken t1;
    MockToken t2;
    address admin = address(0xA11CE);
    address alice = address(0xA1);
    bytes32[] chain;

    function setUp() public {
        // chain[0] = secret, chain[i] = keccak(chain[i-1]); head = chain[N]
        chain.push(keccak256("secret"));
        for (uint256 i = 1; i <= 8; i++) chain.push(keccak256(abi.encodePacked(chain[i - 1])));
        rng = new HashChainRandomness(admin, chain[8]);
        machine = new LycheeMachine(admin, rng, 1 ether, 500, 2500, 1 hours);
        vm.startPrank(admin);
        rng.setMachine(machine);
        t0 = new MockToken("A");
        t1 = new MockToken("B");
        t2 = new MockToken("C");
        MockToken[3] memory ts = [t0, t1, t2];
        for (uint8 r = 0; r < 3; r++) {
            ts[r].mint(admin, 1_000e18);
            uint256 id = machine.listReward(ts[r], r, 10e18);
            ts[r].approve(address(machine), type(uint256).max);
            machine.addInventory(id, 50);
        }
        machine.setPaidPullsEnabled(true);
        vm.stopPrank();
        vm.deal(alice, 100 ether);
    }

    function test_revealsInOrderAndSettles() public {
        vm.startPrank(alice);
        uint256 a = machine.pull{value: 1 ether}(bytes32("a"));
        uint256 b = machine.pull{value: 1 ether}(bytes32("b"));
        vm.stopPrank();
        assertEq(rng.pendingRequests(), 2);

        vm.startPrank(admin);
        vm.expectRevert(HashChainRandomness.WrongSeed.selector);
        rng.reveal(chain[6]); // skipping a link is impossible
        rng.reveal(chain[7]);
        rng.reveal(chain[6]);
        vm.stopPrank();

        (, LycheeMachine.Status sa,,,,,,,) = machine.pulls(a);
        (, LycheeMachine.Status sb,,,,,,,) = machine.pulls(b);
        assertEq(uint8(sa), uint8(LycheeMachine.Status.Settled));
        assertEq(uint8(sb), uint8(LycheeMachine.Status.Settled));
        assertEq(rng.head(), chain[6]);
    }

    function test_randomnessIsRecomputable() public {
        vm.prank(alice);
        uint256 a = machine.pull{value: 1 ether}(bytes32("a"));
        vm.recordLogs();
        vm.prank(admin);
        rng.reveal(chain[7]);
        bytes32 expected = keccak256(abi.encode(chain[7], bytes32("a"), a));
        // Settled event carries the same randomness anyone can recompute.
        (,, uint8 rarity,,,,,,) = machine.pulls(a);
        uint256 roll = uint256(keccak256(abi.encode(expected, a, "rarity"))) % 10_000;
        uint8 want = roll < 500 ? 2 : roll < 3000 ? 1 : 0;
        assertEq(rarity, want);
    }

    function test_onlyMachineRequests() public {
        vm.expectRevert(HashChainRandomness.OnlyMachine.selector);
        rng.requestRandomness(1, bytes32(0));
    }

    function test_nothingToReveal() public {
        vm.prank(admin);
        vm.expectRevert(HashChainRandomness.NothingToReveal.selector);
        rng.reveal(chain[7]);
    }

    function test_refundedPullDoesNotBlockChain() public {
        vm.startPrank(alice);
        uint256 a = machine.pull{value: 1 ether}(bytes32("a"));
        uint256 b = machine.pull{value: 1 ether}(bytes32("b"));
        vm.stopPrank();
        vm.warp(block.timestamp + 1 hours);
        machine.refund(a);
        vm.startPrank(admin);
        rng.reveal(chain[7]); // delivery fails (refunded) but the chain advances
        rng.reveal(chain[6]);
        vm.stopPrank();
        (, LycheeMachine.Status sb,,,,,,,) = machine.pulls(b);
        assertEq(uint8(sb), uint8(LycheeMachine.Status.Settled));
    }

    function test_commitChainRequiresNoPending() public {
        vm.prank(alice);
        machine.pull{value: 1 ether}(bytes32("a"));
        vm.prank(admin);
        vm.expectRevert(HashChainRandomness.PendingRequests.selector);
        rng.commitChain(bytes32(uint256(1)));
    }

    function test_revealWithTooLittleGasRevertsInsteadOfBurningTheSeed() public {
        vm.prank(alice);
        uint256 a = machine.pull{value: 1 ether}(bytes32("a"));
        vm.prank(admin);
        vm.expectRevert(HashChainRandomness.InsufficientGas.selector);
        rng.reveal{gas: 600_000}(chain[7]);
        // Nothing advanced: the same seed still settles the pull once enough gas is supplied.
        assertEq(rng.head(), chain[8]);
        vm.prank(admin);
        rng.reveal(chain[7]);
        (, LycheeMachine.Status sa,,,,,,,) = machine.pulls(a);
        assertEq(uint8(sa), uint8(LycheeMachine.Status.Settled));
    }

    function test_callbackFitsWorstCaseTier() public {
        // Fill the common tier to the 64-reward cap with 1-capsule rewards, then settle into it.
        vm.startPrank(admin);
        for (uint256 i = 0; i < 63; i++) {
            MockToken t = new MockToken("X");
            t.mint(admin, 1e18);
            uint256 id = machine.listReward(t, 0, 1e18);
            t.approve(address(machine), type(uint256).max);
            machine.addInventory(id, 1);
        }
        vm.stopPrank();
        for (uint256 k = 0; k < 4; k++) {
            vm.prank(alice);
            uint256 id = machine.pull{value: 1 ether}(keccak256(abi.encode(k)));
            vm.prank(admin);
            rng.reveal{gas: 1_200_000}(chain[7 - k]);
            (, LycheeMachine.Status st,,,,,,,) = machine.pulls(id);
            assertEq(uint8(st), uint8(LycheeMachine.Status.Settled), "callback ran out of gas");
        }
    }
}
