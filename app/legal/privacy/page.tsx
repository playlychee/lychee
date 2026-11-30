import type { Metadata } from "next";
import { ProsePage } from "@/components/lychee/prose-page";

export const metadata: Metadata = { title: "Privacy Policy", description: "Draft privacy policy for Lychee." };

export default function PrivacyPage() {
  return (
    <ProsePage
      eyebrow="Legal"
      title={<>Privacy <em>policy.</em></>}
      draft="This policy is a working draft prepared for review by qualified counsel and has not been reviewed."
    >
      <h2>What Lychee collects</h2>
      <ul>
        <li><strong>Your public wallet address</strong>, when you connect a wallet. It is used to read your balance and onchain history. Addresses and transactions on Elysium are public by nature.</li>
        <li><strong>Request metadata</strong> such as IP address, briefly held in memory by our servers for rate limiting and abuse prevention. It is not stored in a database.</li>
        <li><strong>Your eligibility confirmation</strong> for each wallet, stored only in your browser&rsquo;s local storage.</li>
      </ul>

      <h2>What Lychee does not collect</h2>
      <ul>
        <li>No accounts, names, emails or passwords.</li>
        <li>No seed phrases or private keys — ever.</li>
        <li>No advertising trackers or third-party analytics.</li>
      </ul>

      <h2>Third parties</h2>
      <p>Your browser loads token artwork from the URLs provided by the Montra Markets API, and reads blockchain data through the Elysium RPC. The wallet picker is Reown AppKit: it loads the wallet list and icons from Reown, and if you connect through WalletConnect (QR code or mobile wallet), your encrypted session messages pass through Reown&rsquo;s relay. Reown analytics are switched off. Those services receive standard request information (such as your IP address) under their own policies. Our server fetches market data (from Montra Markets, and from Dexscreener for Melyon and the tokenised stocks) on your behalf without forwarding your identity. Melyon&rsquo;s artwork loads from Dexscreener&rsquo;s image CDN.</p>

      <h2>Your choices</h2>
      <p>You can disconnect your wallet at any time and clear the stored confirmation by clearing site data in your browser. Onchain transactions are permanent and public, and cannot be deleted by Lychee or anyone else.</p>
    </ProsePage>
  );
}
