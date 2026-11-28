import type { Metadata } from "next";
import Link from "next/link";
import { ProsePage } from "@/components/lychee/prose-page";
import { ACTIVE_NETWORK, ELYSIUM_PARENT_CONTRACTS, NETWORKS } from "@/config/network";
import { EXTERNAL } from "@/config/site";
import { MACHINE_ADDRESS } from "@/config/machine";

export const metadata: Metadata = { title: "Docs", description: "How Lychee works: machines, odds, randomness, contracts, network and wallets." };

const TOC = [
  { id: "overview", label: "Overview" },
  { id: "pulling", label: "Making a pull" },
  { id: "odds", label: "Odds & inventory" },
  { id: "randomness", label: "Randomness" },
  { id: "contracts", label: "Contracts" },
  { id: "network", label: "Network" },
  { id: "wallets", label: "Wallets" },
  { id: "token-approval", label: "Token approval" },
  { id: "market-data", label: "Market data" },
  { id: "security", label: "Security" },
  { id: "status", label: "Launch status" },
];

export default function DocsPage() {
  const m = NETWORKS.mainnet;
  const t = NETWORKS.testnet;
  return (
    <ProsePage eyebrow="Documentation" title={<>How Lychee <em>works.</em></>} lead="Everything a player, a token holder or a reviewer needs to understand the machine." toc={TOC}>
      <h2 id="overview">Overview</h2>
      <p>
        Lychee is a single capsule machine — the <strong>Genesis Machine</strong> — holding a pre-funded inventory of Elysium tokens across three rarity tiers. Each pull draws one capsule. The tier is chosen by published odds; the token is chosen uniformly among tokens in that tier that still have capsules.
      </p>
      <p className="callout">Lychee is <strong>live</strong> on Elysium mainnet. Every pull is paid in HYPE, settled by the contract and recorded onchain.</p>

      <h2 id="pulling">Making a pull</h2>
      <ol>
        <li>Open <Link href="/play">Play</Link> and connect an Elysium-compatible wallet. Lychee offers to add the network if needed.</li>
        <li>Review the entry price, odds and remaining inventory in the side panel.</li>
        <li>Press <em>Pull</em> and confirm the payment in your wallet. Your browser adds its own random seed to the request.</li>
        <li>The operator reveals the next seed and the contract settles your pull, usually within a few seconds. Only then does the machine animate. You can skip the animation, and reduced-motion settings are respected.</li>
        <li>Claim the reward to your wallet, verify it on the <Link href="/fairness">fairness page</Link>, or return to the machine. If a pull isn&rsquo;t settled before the timeout, you can reclaim your payment in full.</li>
      </ol>

      <h2 id="odds">Odds & inventory</h2>
      <table>
        <thead>
          <tr><th>Tier</th><th>Basis points</th><th>Probability</th></tr>
        </thead>
        <tbody>
          <tr><td>Legendary</td><td>500</td><td>5%</td></tr>
          <tr><td>Rare</td><td>2,500</td><td>25%</td></tr>
          <tr><td>Common</td><td>7,000</td><td>70%</td></tr>
        </tbody>
      </table>
      <p>These odds are set in the contract and snapshotted onto every pull when you pay. Two rules keep published odds honest:</p>
      <ul>
        <li><strong>No silent re-weighting.</strong> If any tier runs out, the machine closes instead of redistributing that tier&rsquo;s probability.</li>
        <li><strong>Liability cover.</strong> A pull is accepted only if every tier holds more capsules than there are unresolved pulls, so every pending pull can be settled even if all of them land in the smallest tier.</li>
      </ul>

      <h2 id="randomness">Randomness</h2>
      <p>Each pull combines a seed the operator committed in advance with a seed your browser picks:</p>
      <pre><code>{`head       = keccak256(seed_0)                 // committed onchain before any pull
check      = keccak256(seed_n) == seed_(n-1)   // each reveal is the previous value's preimage
rand       = keccak256(abi.encode(seed_n, userSeed, pullId))
rarityRoll = uint256(keccak256(abi.encode(rand, pullId, "rarity"))) mod 10000
tier       = rarityRoll < 500 ? legendary : rarityRoll < 3000 ? rare : common
token      = stocked[tier][keccak256(abi.encode(rand, pullId, "token")) mod n]`}</code></pre>
      <p>
        <code>HashChainRandomness</code> reveals seeds in strict request order and the contract rejects any seed that doesn&rsquo;t hash to the committed value, so the operator can&rsquo;t pick a seed after seeing your pull. It is still operator-provided: the operator could withhold a reveal (you are refunded after the timeout) and, knowing future seeds, could try to steer request ordering. The <Link href="/fairness#verify">verifier</Link> recomputes every step for any pull.
      </p>
      <p>
        As of November 2026 Elysium documents no VRF, Pyth Entropy or Chainlink deployment, and <code>prevrandao</code> is not usable randomness on this Arbitrum Orbit chain. Lychee relies on the operator hash chain described above and will move to an independent source as soon as one exists on Elysium.
      </p>

      <h2 id="contracts">Contracts</h2>
      <ul>
        <li><code>LycheeMachine</code> — configuration, pre-funded inventory, escrowed payments, odds snapshots, settlement into claimable balances, refunds after timeout, pause, role-based access (admin, operator, pauser, restocker).</li>
        <li><code>HashChainRandomness</code> — operator hash-chain commit-reveal provider.</li>
      </ul>
      <p>Key properties enforced and tested (35 Foundry tests, including a fuzzed accounting invariant):</p>
      <ul>
        <li>Rewards are paid only from pre-funded inventory, never from other players&rsquo; payments.</li>
        <li>Payments stay in escrow until settlement; proceeds can never be withdrawn from escrow.</li>
        <li>Duplicate and late settlements revert; refunded pulls can never settle.</li>
        <li>Fee-on-transfer tokens are rejected at funding; claims are re-entrancy guarded.</li>
        <li>Pausing stops new pulls but never blocks claims or refunds.</li>
      </ul>
      <p>
        The contracts are <strong>not independently audited</strong>
        {MACHINE_ADDRESS ? <> and are deployed at <code>{MACHINE_ADDRESS}</code>.</> : <>.</>}
      </p>

      <h2 id="network">Network</h2>
      <table>
        <tbody>
          <tr><td>Network</td><td>{m.name} (Kinetiq&rsquo;s L2 for the Hyperliquid ecosystem)</td></tr>
          <tr><td>Chain ID</td><td><code>{m.chainId}</code> — verified via <code>eth_chainId</code></td></tr>
          <tr><td>Native currency</td><td>HYPE, 18 decimals</td></tr>
          <tr><td>Public RPC</td><td><code>{m.rpcUrl}</code></td></tr>
          <tr><td>Explorer</td><td><a href={EXTERNAL.explorer}>elysium.kinetiq.xyz/explorer</a></td></tr>
          <tr><td>Settles to</td><td>HyperEVM (chain 999)</td></tr>
          <tr><td>Testnet</td><td>chain <code>{t.chainId}</code>, <code>{t.rpcUrl}</code></td></tr>
          <tr><td>Blocks</td><td>~100 ms; batches post to HyperEVM roughly every 15 minutes</td></tr>
          <tr><td>HyperEVM inbox</td><td><code>{ELYSIUM_PARENT_CONTRACTS.inbox}</code></td></tr>
        </tbody>
      </table>
      <p>
        Montra&rsquo;s RPC only accepts writes to Montra contracts and simple transfers, so Lychee never uses it for its own contracts. Deployment uses a general provider or the Kinetiq RPC. This app is configured for <strong>{ACTIVE_NETWORK.name}</strong>.
      </p>

      <h2 id="wallets">Wallets</h2>
      <p>
        Wallet connections use Reown AppKit: any EVM browser wallet (MetaMask, Rabby and others) or a mobile wallet through WalletConnect by scanning a QR code. If your wallet is on another network, Lychee offers to switch and, if needed, to add Elysium. Lychee never asks for a seed phrase or private key, never requests token approvals, and never sends a transaction without your click.
      </p>

      <h2 id="token-approval">Token approval</h2>
      <p>A token appears in a machine only after all of the following:</p>
      <ol>
        <li>Identified by contract address on Elysium — never by ticker alone (tickers can be copied).</li>
        <li><code>symbol()</code> and <code>decimals()</code> read onchain and matched to market data.</li>
        <li>Active, liquid market with transparent pricing.</li>
        <li>Transfer behaviour checked on a mainnet fork: no fees, rebasing or blocklists that would break settlement.</li>
        <li>Actually deposited in the machine contract before any pull can draw it.</li>
      </ol>
      <p>See <Link href="/pool">the reward pool</Link> for the discovered → approved → funded breakdown.</p>

      <h2 id="market-data">Market data</h2>
      <p>
        Prices, 24h change, market caps, artwork and hourly candles come from the <a href={EXTERNAL.montra}>Montra Markets</a> public API through a server-side adapter cached for 20 seconds. If the API is unavailable, Lychee shows an unavailable state rather than stale or invented numbers. Estimated values are never guarantees.
      </p>

      <h2 id="security">Security</h2>
      <p>
        The threat model covers re-entrancy, unauthorised withdrawals, replayed or duplicate settlements, under-funded tiers, decimals mistakes, hostile ERC-20s, randomness manipulation, stuck requests, configuration changes during pending pulls and emergency pauses. The repository&rsquo;s <code>SECURITY.md</code> and <code>ARCHITECTURE.md</code> hold the full review. Report vulnerabilities privately; never test against production funds.
      </p>

      <h2 id="status">Launch status</h2>
      <p>Lychee is live. These items are still outstanding and are disclosed rather than hidden:</p>
      <ul>
        <li>An independent, verifiable randomness source on Elysium (today: operator hash chain).</li>
        <li>An independent smart-contract audit.</li>
        <li>A multisig with timelock for admin control (today: a single admin key).</li>
        <li>Spending limits, cool-off periods and self-exclusion.</li>
        <li>Jurisdiction-specific legal review, eligibility and age controls.</li>
      </ul>
    </ProsePage>
  );
}
