import type { Metadata } from "next";
import Link from "next/link";
import { ProsePage } from "@/components/lychee/prose-page";
import { LycheeSeed } from "@/components/lychee/botanical";
import { LIVE } from "@/config/machine";

export const metadata: Metadata = { title: "About", description: "Why Lychee exists, and what it deliberately is not." };

export default function AboutPage() {
  return (
    <ProsePage eyebrow="About" title={<>A different way to <em>discover Elysium.</em></>} lead="A little mystery. A transparent mechanism.">
      <div className="float-right -mr-2 ml-6 hidden w-[120px] sm:block">
        <LycheeSeed opacity={0.5} />
      </div>
      <p>
        Elysium is young, fast and crowded with new tokens. Most people meet them through a ranked table — a wall of tickers sorted by whatever moved most today. Lychee offers a quieter door: a single capsule machine, a handful of carefully verified tokens, and one pull at a time.
      </p>
      <p>
        The machine is the product. Everything else — the reward pool, the activity log, the fairness page — exists so that anyone can see exactly what the machine holds, how it decides, and what it has paid out.
      </p>

      <h2>What Lychee is</h2>
      <ul>
        <li>An onchain gacha machine for discovering the tokens of Elysium.</li>
        <li>A curated pool: every reward is identified by contract address, not by ticker.</li>
        <li>Published odds, to the basis point, snapshotted for every pull.</li>
        <li>A free demo that works today, with every result verifiable in your browser.</li>
      </ul>

      <h2>What Lychee is not</h2>
      <ul>
        <li>Not a casino, a lobby of games, or a roulette wheel.</li>
        <li>Not an investment product. Rewards can lose value, and nothing is guaranteed.</li>
        <li>Not a token launch. There is no Lychee token, and none is planned as part of this release.</li>
        <li>Not affiliated with Kinetiq, Montra Markets or any token in the pool. Lychee is independent.</li>
      </ul>

      <h2>Where it stands</h2>
      <p>
        {LIVE ? (
          <>
            Paid pulls are live on Elysium mainnet. The contracts are tested but <strong>not independently audited</strong>, and randomness comes from an operator-committed hash chain rather than an independent oracle — Elysium does not yet offer one. The free demo remains available. The <Link href="/fairness">fairness page</Link> lists exactly what you can verify and what you have to trust.
          </>
        ) : (
          <>
            Today Lychee runs in demo mode. The contracts are written and tested, but they are not audited and not deployed, and paid pulls are switched off. Elysium does not yet document an independent randomness source, and we would rather wait than ask you to trust a mechanism we cannot prove. The <Link href="/fairness">fairness page</Link> lists every outstanding requirement.
          </>
        )}
      </p>

      <h2>The name</h2>
      <p>
        A lychee keeps its fruit hidden under a rough, crimson shell. You only know what is inside once you open it — which is the whole idea. The fruit of chance.
      </p>
    </ProsePage>
  );
}
