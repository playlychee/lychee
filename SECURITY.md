# SECURITY — threat model and launch gate

> **Status: NOT AUDITED. Live on Elysium mainnet with paid pulls.** Nothing in this repository has been reviewed by an independent auditor. Randomness is operator-provided, a single admin key controls the machine, there has been no legal review, and there are no spending limits or self-exclusion. Do not describe it as audited or "provably fair".

## Assets at risk

Player payments in escrow · funded reward inventory · settled-but-unclaimed rewards · proceeds · admin/operator keys · the hash-chain secret · the integrity of published odds.

## Threats and mitigations

| # | Threat | Mitigation | Tested |
|---|---|---|---|
| T1 | Re-entrancy via hostile ERC-20 on claim/inventory | `nonReentrant` on all external state-changing paths; CEI ordering; pull-pattern claims | `test_reentrantClaimBlocked` |
| T2 | Unauthorised withdrawal of inventory/proceeds | `AccessControl` roles; proceeds exclude escrow; inventory withdrawals cannot breach pending cover | `test_onlyAdminCanConfigure`, `test_proceedsExcludeEscrow`, `test_withdrawInventoryRespectsPending` |
| T3 | Replay / duplicate settlement | Status machine `Pending → Settled|Refunded`; only provider may fulfil | `test_duplicateSettlementBlocked`, `test_onlyProviderCanFulfill`, `test_unknownPullCannotSettle` |
| T4 | Insufficient inventory / unpayable outcome | Every tier must hold `> pendingPulls` capsules to accept a pull; deactivation/withdrawal re-checks | `test_tierCapacityCoversPendingPulls`, `test_everyPendingPullCanSettleEvenInWorstCase`, `test_deactivateRespectsPending` |
| T5 | Rewards paid from later players' money | Rewards only from token inventory; payments only to escrow/proceeds | fuzz `testFuzz_accountingInvariant` (balance == inventory + owed; HYPE == escrow + proceeds) |
| T6 | Incorrect decimals | Amounts stored in raw token units per reward; registry decimals verified onchain; ops CLI prints units per token | `pnpm verify:tokens` |
| T7 | Malicious ERC-20 (fee-on-transfer, rebasing down) | `addInventory` requires exact received amount | `test_rejectsFeeOnTransferToken` |
| T8 | Blocklisting / paused token blocks settlement | Settlement only credits balances; transfer happens at claim | design |
| T9 | Randomness manipulation | Odds snapshotted at request; provider pluggable; hash-chain order enforced; player seed mixed in | `test_revealsInOrderAndSettles`, `test_randomnessIsRecomputable` |
| T10 | Stuck/pending requests | Full refund after `settlementTimeout` (5 min – 7 days); anyone can trigger; late fulfil reverts; refunded slots don't block the chain | `test_refundAfterTimeoutAndLateFulfillBlocked`, `test_refundedPullDoesNotBlockChain` |
| T11 | Config change affects unresolved outcomes | Per-pull odds snapshot; provider swap blocked while pending | `test_configChangeDoesNotAffectPendingOdds`, `test_cannotSwapProviderWithPendingPulls` |
| T12 | Emergency | `pause` stops pulls; claims and refunds continue; only admin unpauses | `test_pauseBlocksPullsButNotClaimsOrRefunds`, `test_onlyAdminUnpauses` |
| T13 | Accidental mainnet deploy / paid enablement | Paid pulls default off in contract and app; deploy script refuses chain 99901 without `LYCHEE_ALLOW_MAINNET=I_UNDERSTAND`; never enables paid pulls | `test_paidPullsDisabledByDefault` |
| T14 | Stray HYPE sent to contract | `receive()` reverts | `test_directTransferRejected` |

## Residual risks (known, unresolved)

1. **Randomness.** `HashChainRandomness` is operator-provided. The operator can (a) withhold a reveal, forcing a refund when an outcome is unfavourable — a selective-abort bias; (b) knowing future seeds, insert its own pulls ahead of a pending request to steer which seed it receives. Elysium's single sequencer is also trusted for ordering. Paid pulls are live on this trust assumption, and it is disclosed on the site.
2. **Unbounded loops** over a tier's rewards are capped at 64 per tier (gas bound).
3. **Admin power.** The admin can change odds for *future* pulls, withdraw unreserved inventory and proceeds. The admin is currently a single key (the deployer); move it to a multisig with a timelock.
4. **Token risk.** Rewards can lose value; token contracts may be upgradeable or have owner controls. Transfer behaviour was checked on a mainnet fork for all 16 tokens (TOKEN_REGISTRY.md), but a token owner could change it later. Melyon isn't a Montra launch: the restock service buys it only through one allowlisted Uniswap v4 pool (`services/restock/pools.mjs`, key checked against the pool id), and its hook is not vetted by the Montra registry. KNTQ is bought with HYPE through one allowlisted KNTQ/WHYPE pool. Restocking spends only swept pull proceeds plus `SUBSIDY_HYPE` of operator funds (a persisted credit), never more; a capsule worth over `MAX_CAPSULE_COST_X` × its tier value is not bought. Tokenised stocks (wNVDAx, wQQQx, wSPYx, EQTSLA) are bridged HyperCore assets whose issuers can restrict holders; their value and transferability depend on those issuers, and their eligibility rules (e.g. no US persons for xStocks) are disclosed but not enforced onchain.
5. **Frontend supply chain.** Pin dependencies, review updates, serve with a strict CSP.
6. **Rate limiting** is per-instance in memory.

## Automation key (reveal + restock)

The ops wallet runs `pnpm keeper` and holds `OPERATOR_ROLE` on `HashChainRandomness` plus `RESTOCKER_ROLE` on the machine. `RESTOCKER_ROLE` can only `addInventory` to existing listings and `sweepProceeds` to the admin-set `treasury`. It cannot list tokens, withdraw inventory, change odds, pause or touch escrow (`test_restockerCanOnlyTopUpAndSweepToTreasury`). If the key leaks, the exposure is the ops wallet's float plus unswept proceeds, never the reward pool. The restock service enforces a gas reserve, per-run and per-day spend caps, slippage limits, and a price-sanity check against Montra's listed price before every swap.

## Reveal service

- Holds only `OPERATOR_ROLE` on `HashChainRandomness`; it cannot touch funds, odds or inventory. The deploy script grants it and removes the role from the deployer.
- Key from an encrypted v3 keystore (preferred) or a secret-manager-injected variable; refuses to start on an unexpected chain ID or without the role.
- The chain file predicts every outcome: store it like a private key. Compromise = players can be front-run → pause, rotate the chain (`commitChain`) once pending requests drain.
- Liveness: if it stops, pulls become refundable after the timeout. Monitor `/health` and the `hash chain running low` warning.

## Web application

- No secrets in client bundles; only `NEXT_PUBLIC_*` values are exposed. Provider keys belong in `ELYSIUM_RPC_URL_SERVER`.
- All route inputs validated with zod; the candles proxy only serves registry addresses.
- External images load with `referrerPolicy="no-referrer"`; external links use `rel="noreferrer"`.
- The app never requests token approvals, never auto-sends transactions and never asks for seed phrases or private keys. Every paid pull needs an explicit review, an eligibility acknowledgement and a wallet confirmation; Lychee never pulls again on its own.

## Launch gate (all required before `setPaidPullsEnabled(true)`)

The owner decided on 2026-11-28 to run paid pulls before this gate was complete; LAUNCH.md lists what is still outstanding.

- [ ] Independent, verifiable randomness available on Elysium and integrated behind `IRandomnessProvider`
- [ ] Independent smart-contract audit, findings resolved, report published
- [ ] Admin = multisig with timelock; operator/pauser keys separated; key ceremony documented
- [ ] Fork tests of transfer behaviour for every funded token
- [ ] Funded inventory and treasury policy (max liability per tier, refill procedure)
- [ ] Jurisdiction-specific legal opinion; eligibility, age and geo controls; spending limits/self-exclusion where required
- [ ] Monitoring and alerting on `ops` checks (tier cover, pending age, RPC chain ID)
- [ ] Incident response runbook and bug bounty
- [ ] Explicit written authorisation to deploy to mainnet and to enable paid pulls

## Reporting a vulnerability

Do not open a public issue. Contact the maintainers privately (set a `security@` address before launch) with steps to reproduce. Never test against production funds.
