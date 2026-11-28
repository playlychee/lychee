import type { Metadata } from "next";
import { SectionHeader } from "@/components/lychee/section";
import { WalletPortfolio } from "@/components/wallet/wallet-portfolio";

export const metadata: Metadata = { title: "Portfolio", description: "Your confirmed pulls, claimable rewards and pending settlements." };

export default function PortfolioPage() {
  return (
    <div className="page pt-12 sm:pt-16">
      <SectionHeader as="h1" eyebrow="Portfolio" title={<>The garden is <em>yours to explore.</em></>} lead="Your confirmed pulls, claimable rewards and pending settlements, read from the contract." />
      <section className="mt-10" aria-labelledby="onchain-h">
        <h2 id="onchain-h" className="panel-title mb-3">Onchain · connected wallet</h2>
        <WalletPortfolio />
      </section>
    </div>
  );
}
