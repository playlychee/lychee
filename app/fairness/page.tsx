import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowUpRight } from "lucide-react";
import { Verifier } from "@/components/fairness/verifier";
import { Section, SectionHeader } from "@/components/lychee/section";
import { OddsBar } from "@/components/machine/odds-bar";
import { RarityBreakdownLive } from "@/components/fairness/observed";
import { ELYSIUM_CANONICAL, ACTIVE_NETWORK, explorerAddress } from "@/config/network";
import { GENESIS, MACHINE_ADDRESS, RANDOMNESS_ADDRESS, RARITY_META, RARITIES } from "@/config/machine";
import { REGISTRY } from "@/config/tokens";

export const metadata: Metadata = {
  title: "Fairness",
  description: "How Lychee decides outcomes, where randomness comes from, what you can verify and what you still have to trust.",
};

const STATUS = [
  { k: "Randomness", v: "Operator hash chain", d: "A 100,000-link hash chain committed onchain before any pull, revealed in strict order and mixed with your own seed. The operator could withhold a reveal; you can then reclaim your payment after the timeout." },
  { k: "Audit", v: "Not audited", d: "No independent audit has been performed. Only pay what you are comfortable losing." },
  { k: "Contracts", v: MACHINE_ADDRESS ? "Deployed" : "Not configured", d: MACHINE_ADDRESS ?? "No machine address is configured for this network." },
  { k: "Configuration", v: `v${GENESIS.configVersion}`, d: "Odds 500 / 2,500 / 7,000 bps. Snapshotted per pull onchain." },
  { k: "Mode", v: "Live · onchain", d: `Every pull is paid in HYPE and settled by the Lychee contract on ${ACTIVE_NETWORK.name}.` },
  { k: "Inventory", v: "Pre-funded", d: "Every reward is deposited in the contract before it can be drawn. Pulls are refused when any tier runs out." },
];

const FLOW = [
  { n: "01", t: "Commit", d: "Before any pull, the operator commits the head of a hash chain onchain. Each seed is fixed in advance as the preimage of the previous one." },
  { n: "02", t: "Request", d: "You pay and submit your own random seed. The contract snapshots the odds and records the pull." },
  { n: "03", t: "Reveal", d: "The operator reveals the next seed. The contract checks it hashes to the committed value, then mixes it with your seed and pull ID." },
  { n: "04", t: "Settle", d: "keccak256 of that randomness picks the rarity band, then a token among those still stocked in it. Your reward is credited to claim." },
];

const VERIFIABLE = [
  "Each revealed seed hashes to the previous one — it was fixed before your pull",
  "Randomness, rarity roll and token pick follow exactly from the onchain inputs",
  "The odds used were snapshotted onchain when you paid",
  "Token contract addresses, symbols and decimals (onchain reads)",
  "Settlement events, balances, inventory and claims",
];

const TRUSTED = [
  "The operator generated the hash chain and knows future seeds",
  "The operator could withhold a reveal after seeing your seed (you are refunded after the timeout)",
  "A single admin key can pause the machine and change configuration",
  "Elysium orders transactions through a single sequencer",
  "Market prices and token artwork come from the Montra API",
];

const LIMITS = [
  "Not provably fair. We will not use that phrase until randomness is independently verifiable on Elysium.",
  "Paid pulls use operator-provided randomness and contracts that have not been independently audited. Only pay what you are comfortable losing.",
  "No VRF, Pyth Entropy or Chainlink deployment is documented on Elysium as of November 2026.",
  "Transfer behaviour (fees, blocklists, rebasing) of reward tokens has not been tested; the contract rejects fee-on-transfer tokens at funding time.",
  "Estimated values use live Montra prices and are not a guarantee of what a reward is worth or can be sold for.",
  "No legal review has been completed. Check whether games of chance are permitted where you live.",
];

export default function FairnessPage() {
  return (
    <>
      <div className="page pt-12 sm:pt-16">
        <SectionHeader
          as="h1"
          eyebrow="Fairness & transparency"
          title={<>Chance should be <em>transparent.</em></>}
          lead="Everything that decides a result is published here — including the parts you can verify yourself and the parts you still have to trust."
        />
        <dl className="mt-10 grid gap-px overflow-hidden border border-line bg-line sm:grid-cols-2 lg:grid-cols-3" style={{ borderRadius: 2 }}>
          {STATUS.map((s) => (
            <div key={s.k} className="bg-bg-1 p-5">
              <dt className="panel-title">{s.k}</dt>
              <dd className="mt-2 font-serif text-[22px] leading-tight">{s.v}</dd>
              <dd className={`t-caption mt-1.5 ${s.d.startsWith("0x") ? "num break-all" : ""}`}>{s.d}</dd>
            </div>
          ))}
        </dl>
      </div>

      <Section id="verify" className="mt-16 sm:mt-20">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[0.8fr_1.2fr]">
          <SectionHeader eyebrow="Verifier" title={<>Check a <em>result.</em></>} lead="Enter a pull number or the transaction hash of a pull. Your browser reads the events from Elysium and recomputes the seed link, randomness, rarity roll and token pick step by step." />
          <Suspense fallback={<div className="ghost h-11 w-full" />}>
            <Verifier />
          </Suspense>
        </div>
      </Section>

      <Section id="how">
        <SectionHeader eyebrow="Mechanism" title={<>How an outcome is <em>decided.</em></>} />
        <ol className="mt-8 grid gap-px overflow-hidden border border-line bg-line md:grid-cols-4" style={{ borderRadius: 2 }}>
          {FLOW.map((f) => (
            <li key={f.n} className="bg-bg p-6">
              <div className="num text-[12px] text-fg-2">{f.n}</div>
              <div className="t-subtitle mt-1">{f.t}</div>
              <p className="t-label mt-2">{f.d}</p>
            </li>
          ))}
        </ol>
        <p className="t-label mt-4 max-w-[760px]">
          The animation starts only after the contract has settled your pull. It never decides anything, and you can skip it. The randomness provider fulfils each pull exactly once, and settlement credits a claimable balance you withdraw to your wallet. See <Link href="/docs#randomness" className="link">the documentation</Link>.
        </p>
      </Section>

      <Section id="odds">
        <SectionHeader eyebrow="Probabilities" title={<>The published <em>distribution.</em></>} />
        <div className="card mt-8 p-6">
          <OddsBar height={12} />
          <table className="mt-6 w-full text-[13.5px]">
            <thead>
              <tr className="border-b border-line text-left">
                {["Rarity", "Basis points", "Probability", "Roll range", "Tokens"].map((h) => (
                  <th key={h} scope="col" className="h-9 font-normal t-caption">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...RARITIES].reverse().map((r, i, arr) => {
                const start = arr.slice(0, i).reduce((s, x) => s + RARITY_META[x].bps, 0);
                return (
                  <tr key={r} className="h-11 border-b border-line/60 last:border-0">
                    <td style={{ color: r === "common" ? "var(--fg)" : RARITY_META[r].tone }}>{RARITY_META[r].label}</td>
                    <td className="num">{RARITY_META[r].bps}</td>
                    <td className="num">{(RARITY_META[r].bps / 100).toFixed(2)}%</td>
                    <td className="num">{start}–{start + RARITY_META[r].bps - 1}</td>
                    <td className="num">{REGISTRY.filter((t) => t.rarity === r).length}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="mt-6">
          <RarityBreakdownLive />
        </div>
      </Section>

      <Section id="trust">
        <SectionHeader eyebrow="Trust" title={<>What you can check, <em>what you can&rsquo;t.</em></>} />
        <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="card p-6">
            <div className="panel-title text-up">Independently verifiable</div>
            <ul className="mt-4 flex flex-col gap-3">
              {VERIFIABLE.map((v) => (
                <li key={v} className="flex gap-3 text-[14px]"><span className="mt-2 h-1 w-1 shrink-0 bg-up" aria-hidden />{v}</li>
              ))}
            </ul>
          </div>
          <div className="card p-6">
            <div className="panel-title text-gold">Operator-provided or trusted</div>
            <ul className="mt-4 flex flex-col gap-3">
              {TRUSTED.map((v) => (
                <li key={v} className="flex gap-3 text-[14px]"><span className="mt-2 h-1 w-1 shrink-0 bg-gold" aria-hidden />{v}</li>
              ))}
            </ul>
          </div>
        </div>
      </Section>

      <Section id="contracts">
        <SectionHeader eyebrow="Contracts" title={<>Addresses, <em>verified.</em></>} lead={`Lychee\u2019s contracts and every reward token, read onchain from ${ACTIVE_NETWORK.name} (chain ${ACTIVE_NETWORK.chainId}).`} />
        <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="card p-6">
            <div className="panel-title">Lychee</div>
            <dl className="mt-4 flex flex-col gap-3 text-[13.5px]">
              <div className="flex justify-between gap-4"><dt className="text-fg-1">LycheeMachine</dt><dd className="num min-w-0 break-all text-right">{MACHINE_ADDRESS ? <a href={explorerAddress(MACHINE_ADDRESS) ?? "#"} target="_blank" rel="noreferrer" className="link">{MACHINE_ADDRESS}</a> : "Not configured"}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-fg-1">Randomness provider</dt><dd className="num min-w-0 break-all text-right">{RANDOMNESS_ADDRESS ? <a href={explorerAddress(RANDOMNESS_ADDRESS) ?? "#"} target="_blank" rel="noreferrer" className="link">{RANDOMNESS_ADDRESS}</a> : "Not configured"}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-fg-1">Source</dt><dd>contracts/src in the repository</dd></div>
            </dl>
            <div className="panel-title mt-8">Elysium canonical</div>
            <dl className="mt-4 flex flex-col gap-3 text-[13px]">
              {Object.entries(ELYSIUM_CANONICAL).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4">
                  <dt className="text-fg-1">{k}</dt>
                  <dd className="min-w-0 text-right">
                    <a href={explorerAddress(v) ?? "#"} target="_blank" rel="noreferrer" className="num link break-all">{v}</a>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="card p-6">
            <div className="panel-title">Reward tokens · Montra top 15, Melyon + tokenised stocks</div>
            <ul className="mt-4 flex flex-col">
              {REGISTRY.map((t) => (
                <li key={t.address} className="flex items-center justify-between gap-3 border-b border-line/60 py-2 text-[13px] last:border-0">
                  <span className="w-[86px] shrink-0">{t.symbol}</span>
                  <a href={explorerAddress(t.address) ?? "#"} target="_blank" rel="noreferrer" className="num link min-w-0 truncate text-fg-1">{t.address}</a>
                  <span className="t-caption num shrink-0">{t.decimals} dp</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Section>

      <Section id="limitations">
        <SectionHeader eyebrow="Known limitations" title={<>Said <em>plainly.</em></>} />
        <ul className="mt-8 grid gap-px overflow-hidden border border-line bg-line md:grid-cols-2" style={{ borderRadius: 2 }}>
          {LIMITS.map((l, i) => (
            <li key={l} className="flex gap-4 bg-bg p-5 text-[14px] text-fg-1">
              <span className="num text-[12px] text-fg-3">{String(i + 1).padStart(2, "0")}</span>
              {l}
            </li>
          ))}
        </ul>
        <Link href="/docs#security" className="link mt-6 inline-flex items-center gap-1 text-[13.5px]">
          Security model and threat review <ArrowUpRight size={13} aria-hidden />
        </Link>
      </Section>
    </>
  );
}
