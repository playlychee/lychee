import type { Metadata } from "next";
import { SectionHeader } from "@/components/lychee/section";
import { DemoHistory } from "@/components/machine/demo-history";
import { WalletPortfolio } from "@/components/wallet/wallet-portfolio";

export const metadata: Metadata = { title: "Portfolio", description: "Your confirmed pulls, rewards and demo history." };

export default function PortfolioPage() {
  return (
    <div className="page pt-12 sm:pt-16">
      <SectionHeader as="h1" eyebrow="Portfolio" title={<>The garden is <em>yours to explore.</em></>} lead="Confirmed onchain pulls and rewards for your connected wallet, with your demo history kept entirely separate." />
      <section className="mt-10" aria-labelledby="onchain-h">
        <h2 id="onchain-h" className="panel-title mb-3">Onchain · connected wallet</h2>
        <WalletPortfolio />
      </section>
      <section className="mt-16" aria-labelledby="demo-h">
        <div className="mb-3 flex items-center gap-3">
          <h2 id="demo-h" className="panel-title">Demo history · this browser only</h2>
          <span className="tag border-gold/40 text-gold">Demo</span>
        </div>
        <DemoHistory showBreakdown />
      </section>
    </div>
  );
}
