import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { SectionHeader } from "@/components/lychee/section";
import { GENESIS, LIVE } from "@/config/machine";

export const metadata: Metadata = { title: "FAQ", description: "Questions worth asking before you pull." };

const FAQ: { q: string; a: ReactNode }[] = [
  { q: "What is Lychee?", a: "An onchain capsule machine for discovering tokens on Elysium. Each pull opens one capsule containing a quantity of one token from the machine's reward pool." },
  LIVE
    ? { q: "Does it cost anything?", a: `A paid pull costs ${GENESIS.priceHype} HYPE plus network gas, and you confirm every one in your wallet. The free demo costs nothing and transfers nothing.` }
    : { q: "Does it cost anything right now?", a: "No. Lychee is in demo mode: pulls are free, nothing is deposited and nothing is transferred. Paid pulls are switched off." },
  { q: "Can I win real tokens in the demo?", a: "No. Demo results show what a real pull would have produced at current prices, but they carry no value and cannot be claimed." },
  LIVE
    ? { q: "What if my pull never settles?", a: "Your payment stays in escrow in the contract. If the pull isn't settled within the timeout shown before you pay, a Reclaim button returns the full price to you — no one can stop it." }
    : { q: "When will paid pulls open?", a: <>Only after an independent randomness source exists on Elysium, the contracts are independently audited, inventory is funded and legal review is complete. There is no date, and we won&rsquo;t invent one. The full list is in the <Link href="/docs#status" className="link">docs</Link>.</> },
  { q: LIVE ? "How is the price set?" : "What would a paid pull cost?", a: `The price is fixed in HYPE in the contract (currently ${GENESIS.priceHype} HYPE). Any dollar figure is an estimate, and network gas is separate.` },
  { q: "What are the odds?", a: <>Legendary 5%, Rare 25%, Common 70% — published to the basis point. Within a tier, every token with capsules remaining is equally likely. See <Link href="/fairness#odds" className="link">fairness</Link>.</> },
  { q: "Is Lychee provably fair?", a: "We don't use that phrase. Demo results are verifiable against a published commitment, but the seed comes from our server. Onchain randomness on Elysium cannot yet be independently verified, and we document exactly what remains trusted." },
  { q: "How do I verify a result?", a: <>Every demo result has a &ldquo;Verify&rdquo; link. The <Link href="/fairness#verify" className="link">verifier</Link> recomputes the commitment, digest and outcome in your browser.</> },
  { q: "Where do token prices come from?", a: "The Montra Markets public API. If it's unavailable, prices are hidden — never guessed." },
  { q: "Which wallets work?", a: "Any EVM browser wallet that supports custom networks, such as MetaMask or Rabby. Lychee will offer to add Elysium (chain 99901). A wallet isn't needed for the demo." },
  { q: "Will Lychee ever ask for my seed phrase?", a: "Never. Anyone who asks for it is not Lychee." },
  { q: "Is there a Lychee token?", a: "No. Lychee works without its own token, and none is part of this release." },
  { q: "Who runs Lychee?", a: "Lychee is an independent project built on Elysium. It is not affiliated with Kinetiq, Montra Markets or any token in its pool." },
  { q: "Who can use it?", a: <>Paid participation is only for adults where it is lawful; you confirm this before your first paid pull, and Lychee does not verify identity. Read <Link href="/legal/responsible-play" className="link">responsible play</Link>.</> },
];

export default function FaqPage() {
  return (
    <div className="page pt-12 sm:pt-16">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
        <div>
          <SectionHeader as="h1" eyebrow="FAQ" title={<>Questions worth <em>asking first.</em></>} lead="Short answers. If something isn't here, the documentation goes deeper." />
          <Link href="/docs" className="btn btn-secondary mt-8">Read the documentation</Link>
        </div>
        <div className="border-t border-line">
          {FAQ.map((f) => (
            <details key={f.q} className="group border-b border-line">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-[15.5px] text-fg">
                {f.q}
                <span className="num text-[18px] text-fg-2 transition-transform group-open:rotate-45" aria-hidden>+</span>
              </summary>
              <div className="t-label max-w-[620px] pb-6 text-[14.5px] leading-[24px]">{f.a}</div>
            </details>
          ))}
        </div>
      </div>
    </div>
  );
}
