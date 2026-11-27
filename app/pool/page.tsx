import type { Metadata } from "next";
import Link from "next/link";
import { Section, SectionHeader } from "@/components/lychee/section";
import { RarityDistribution } from "@/components/machine/rarity-distribution";
import { DiscoveredList, PoolSets } from "@/components/markets/discovered";
import { RewardMarket } from "@/components/markets/reward-market";

export const metadata: Metadata = {
  title: "Reward Pool",
  description: "Every token in the Genesis Machine: verified contract addresses, live prices, rarity, allocation and odds.",
};

export default function PoolPage() {
  return (
    <>
      <div className="page pt-12 sm:pt-16">
        <SectionHeader
          as="h1"
          eyebrow="Reward pool"
          title={<>One machine. <em>An ecosystem within.</em></>}
          lead="Lychee distinguishes what exists, what is approved and what is actually funded. Only the last can ever be won for real."
        />
        <div className="mt-10">
          <PoolSets />
        </div>
      </div>

      <Section className="mt-16 sm:mt-20">
        <SectionHeader eyebrow="Approved rewards" title={<>The Genesis <em>allocation.</em></>} />
        <div className="mt-8">
          <RewardMarket />
        </div>
      </Section>

      <Section>
        <SectionHeader eyebrow="Odds" title={<>How the fruit <em>falls.</em></>} />
        <div className="mt-8">
          <RarityDistribution />
        </div>
      </Section>

      <Section>
        <SectionHeader
          eyebrow="Discovered, not approved"
          title={<>Elsewhere in <em>the garden.</em></>}
          lead="The largest Elysium tokens by market cap that are not in Lychee's registry. Listed for discovery only — they are not rewards."
          aside={
            <Link href="/docs#token-approval" className="link text-[13.5px]">
              How tokens are approved
            </Link>
          }
        />
        <div className="mt-8">
          <DiscoveredList />
        </div>
      </Section>
    </>
  );
}
