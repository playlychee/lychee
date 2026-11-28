import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Hero } from "@/components/home/hero";
import { ProtocolStats } from "@/components/home/protocol-stats";
import { Art } from "@/components/lychee/art";
import { LycheeBranch, OpenLychee, StepArt } from "@/components/lychee/botanical";
import { Section, SectionHeader } from "@/components/lychee/section";
import { GenesisExperience } from "@/components/machine/genesis-experience";
import { RarityDistribution } from "@/components/machine/rarity-distribution";
import { ActivityTable, LivePanel } from "@/components/markets/activity-feed";
import { RewardMarket } from "@/components/markets/reward-market";
import { TokenCollection } from "@/components/markets/token-collection";
import { LIVE } from "@/config/machine";

const STEPS = [
  { n: "01", title: "Connect", body: "Connect an Elysium-compatible wallet. The demo machine works without one." },
  { n: "02", title: "Open", body: "Review the machine, its entry requirements, published odds and available rewards." },
  { n: "03", title: "Discover", body: "Reveal the result and inspect the transaction — or the demo proof — behind it." },
] as const;

const FAIRNESS = [
  { q: "How outcomes are determined", a: "A committed server seed, your client seed and a nonce are hashed together. The first bytes choose the rarity band; the next choose a token within it." },
  LIVE
    ? { q: "Where randomness originates", a: "Paid pulls: an operator hash chain, committed before any pull and revealed in order, mixed with your seed. Elysium has no independent VRF yet; we'll switch when one exists." }
    : { q: "Where randomness originates", a: "Today: a commit-reveal beacon for demo pulls. Elysium has no documented VRF, so paid pulls stay off until an independent source exists." },
  { q: "How probabilities are published", a: "Bands are fixed in basis points, shown before every pull and snapshotted per pull onchain so later changes can never touch a pending result." },
  { q: "How rewards are funded", a: "Only from pre-funded inventory held by the contract. Payments never fund earlier rewards; the machine closes if any tier runs dry." },
  { q: "How you can verify a result", a: "Every demo pull stores its seeds. The verifier recomputes the commitment, the digest and the outcome in your browser." },
  { q: "What trust remains", a: "The operator could withhold a reveal (refunds follow after a timeout) and Elysium relies on one sequencer. We say so plainly." },
] as const;

export default function Home() {
  return (
    <>
      <Hero />

      <div className="page -mt-2 sm:-mt-6">
        <ProtocolStats />
      </div>

      <Section id="inside">
        <SectionHeader
          index="01"
          eyebrow="The collection"
          title={<>Inside the <em>machine.</em></>}
          lead={LIVE ? "Tokens from across Elysium, each verified by contract address. Prices and inventory are live." : "Fourteen tokens from across Elysium, each verified by contract address. Prices are live; allocations are the Genesis demo's."}
          aside={
            <Link href="/pool" className="link inline-flex items-center gap-1.5 text-[13.5px]">
              Full reward pool <ArrowRight size={13} aria-hidden />
            </Link>
          }
        />
        <div className="mt-8">
          <TokenCollection />
        </div>
      </Section>

      <Section id="machine">
        <SectionHeader index="02" eyebrow="The Genesis Machine" title={<>One pull. <em>One discovery.</em></>} />
        <div className="mt-10">
          <GenesisExperience layout="feature" />
        </div>
      </Section>

      <Section id="rarity">
        <SectionHeader
          index="03"
          eyebrow="Rarity"
          title={<>Not every fruit falls <em>the same.</em></>}
          lead="Three bands, published to the basis point. What you see here is exactly what the outcome function reads."
        />
        <div className="mt-10">
          <RarityDistribution />
        </div>
      </Section>

      <Section id="market">
        <SectionHeader
          index="04"
          eyebrow="Reward market"
          title={<>The fruits of <em>Elysium.</em></>}
          lead="Every reward in the Genesis Machine, with live market data from Montra."
        />
        <div className="mt-8">
          <RewardMarket />
        </div>
      </Section>

      <Section id="activity">
        <SectionHeader
          index="05"
          eyebrow="Activity"
          title={<>Every pull leaves <em>a trace.</em></>}
          lead="Confirmed pulls, read straight from onchain events. Nothing here is simulated."
          aside={
            <Link href="/activity" className="link inline-flex items-center gap-1.5 text-[13.5px]">
              All activity <ArrowRight size={13} aria-hidden />
            </Link>
          }
        />
        <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_320px]">
          <ActivityTable limit={8} />
          <div className="hidden lg:block">
            <LivePanel />
          </div>
        </div>
      </Section>

      <Section id="how-it-works">
        <SectionHeader index="06" eyebrow="How it works" title={<>From garden <em>to wallet.</em></>} />
        <ol className="mt-10 grid gap-px overflow-hidden border border-line bg-line md:grid-cols-3" style={{ borderRadius: 2 }}>
          {STEPS.map((s, i) => (
            <li key={s.n} className="flex flex-col bg-bg p-6 sm:p-8">
              <div className="mx-auto w-full max-w-[200px]">
                <StepArt step={(i + 1) as 1 | 2 | 3} />
              </div>
              <div className="num mt-6 text-[12px] text-fg-2">{s.n}</div>
              <h3 className="t-subtitle mt-1">{s.title}</h3>
              <p className="t-label mt-2 max-w-[300px]">{s.body}</p>
            </li>
          ))}
        </ol>
      </Section>

      <Section id="fairness">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
          <div className="relative">
            <SectionHeader index="07" eyebrow="Fairness" title={<>Chance should be <em>transparent.</em></>} />
            <p className="t-lead mt-4 max-w-[440px]">
              We will not call Lychee &ldquo;provably fair&rdquo; until its randomness can be independently verified on Elysium. Here is precisely what you can check today, and what you still have to trust.
            </p>
            <Link href="/fairness" className="btn btn-secondary mt-8">
              Explore the proof <ArrowUpRight size={14} aria-hidden />
            </Link>
            <pre className="num mt-10 overflow-x-auto border border-line bg-bg-1 p-4 text-[11.5px] leading-[19px] text-fg-1" style={{ borderRadius: 2 }}>
{`commitment = sha256(serverSeed)        // shown first
digest     = hmac_sha256(serverSeed,
               clientSeed + ":" + nonce)
rarity     = u32(digest[0..4]) % 10000
             < 500  → legendary
             < 3000 → rare
             else   → common
token      = sorted(available)[u32(digest[4..8]) % n]`}
            </pre>
            <OpenLychee className="pointer-events-none absolute right-0 top-0 hidden w-[110px] xl:block" opacity={0.3} />
          </div>
          <dl className="grid gap-px self-start overflow-hidden border border-line bg-line sm:grid-cols-2" style={{ borderRadius: 2 }}>
            {FAIRNESS.map((f) => (
              <div key={f.q} className="bg-bg p-6">
                <dt className="text-[14.5px] text-fg">{f.q}</dt>
                <dd className="t-label mt-2">{f.a}</dd>
              </div>
            ))}
          </dl>
        </div>
      </Section>

      <section className="relative isolate mt-28 overflow-hidden sm:mt-36" aria-labelledby="final-cta">
        <div className="absolute inset-0 -z-10" aria-hidden>
          <Art name="night-garden" position="50% 60%" />
          <div className="absolute inset-0 bg-[radial-gradient(60%_80%_at_50%_50%,rgba(8,9,9,0.35),rgba(8,9,9,0.85))]" />
        </div>
        <LycheeBranch className="pointer-events-none absolute -left-24 -top-10 hidden w-[340px] md:block" opacity={0.16} />
        <LycheeBranch className="pointer-events-none absolute -bottom-10 -right-24 hidden w-[320px] -scale-x-100 md:block" opacity={0.14} />
        <div className="page flex flex-col items-center py-28 text-center sm:py-36">
          <div className="eyebrow text-fg-1">A capsule full of Elysium</div>
          <h2 id="final-cta" className="t-hero mt-5 max-w-[760px]">
            Elysium has more <em>to discover.</em>
          </h2>
          <Link href="/play" className="btn btn-primary btn-lg mt-10">
            Enter the machine
          </Link>
        </div>
      </section>
    </>
  );
}
