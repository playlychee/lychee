import type { Metadata } from "next";
import { ProsePage } from "@/components/lychee/prose-page";

export const metadata: Metadata = { title: "Terms of Service", description: "Draft terms of service for Lychee." };

export default function TermsPage() {
  return (
    <ProsePage
      eyebrow="Legal"
      title={<>Terms of <em>service.</em></>}
      draft="These terms are a working draft and have not yet been reviewed by qualified counsel. They apply to paid pulls now; they will be updated once legal review is complete."
      toc={[
        { id: "scope", label: "Scope" },
        { id: "results", label: "How results are decided" },
        { id: "eligibility", label: "Eligibility" },
        { id: "paid", label: "Paid pulls" },
        { id: "risks", label: "Risks" },
        { id: "conduct", label: "Conduct" },
        { id: "liability", label: "Liability" },
        { id: "changes", label: "Changes" },
      ]}
    >
      <h2 id="scope">1. Scope</h2>
      <p>These terms govern your use of the Lychee website and any Lychee smart contracts on the Elysium network (together, the &ldquo;Service&rdquo;). By using the Service you agree to them. If you do not agree, do not use the Service.</p>

      <h2 id="results">2. How results are decided</h2>
      <p>Each result is decided by the Lychee smart contract from a seed committed in advance by Lychee&rsquo;s operator, combined with a seed chosen by your browser. This randomness is operator-provided and has not been independently audited; the method, and what you can and cannot verify, is published on the fairness page. Animations never affect a result.</p>

      <h2 id="eligibility">3. Eligibility</h2>
      <p>Paid participation is available only to persons who are of legal age in their jurisdiction (and in any case at least 18), who are not located in or residents of a restricted jurisdiction, and who are not otherwise prohibited by law from participating. You must not use any tool or technique to circumvent eligibility or location controls.</p>

      <h2 id="paid">4. Paid pulls</h2>
      <ul>
        <li>The price of a pull is stated in HYPE before you confirm. Any dollar figure is an estimate. Network fees are charged separately by the network.</li>
        <li>The probability of each rarity tier is published before you pull and fixed for your pull once it is submitted.</li>
        <li>Rewards are drawn only from inventory held by the contract. If a result cannot be settled within the stated timeout, the full price is refundable.</li>
        <li>Once settled, a reward is credited to your address and can be claimed from the contract.</li>
      </ul>

      <h2 id="risks">5. Risks</h2>
      <p>Participation involves risk of loss. The market value of any reward can be lower than the price you paid and can fall to zero. Nothing on the Service is investment, financial, legal or tax advice. Smart contracts may contain defects; blockchain networks may be congested, unavailable or reorganised; wallets and keys are your responsibility.</p>
      <p>Some rewards are tokenised stocks (tokens issued by third parties that track the price of a share or fund). They are not shares, confer no shareholder rights through the Service, and are subject to their issuers&rsquo; terms, which restrict who may hold them (for example, xStocks are not offered to US persons). You are responsible for making sure you may lawfully receive and hold any reward before you pull. Lychee is not affiliated with any issuer.</p>

      <h2 id="conduct">6. Conduct</h2>
      <p>You agree not to interfere with the Service, exploit defects, manipulate randomness or ordering, impersonate others, or use the Service for unlawful purposes. Lychee will never ask for your seed phrase or private key.</p>

      <h2 id="liability">7. Liability</h2>
      <p>To the maximum extent permitted by law the Service is provided &ldquo;as is&rdquo;, without warranties, and Lychee&rsquo;s aggregate liability is limited to the amount you paid for the pull giving rise to the claim. Nothing limits liability that cannot be limited by law.</p>

      <h2 id="changes">8. Changes</h2>
      <p>These terms may change. Material changes will be announced on the Service before they take effect. Changes never affect a pull that has already been submitted.</p>
    </ProsePage>
  );
}
