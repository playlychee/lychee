import type { Metadata } from "next";
import { ProsePage } from "@/components/lychee/prose-page";
import { LIVE } from "@/config/machine";

export const metadata: Metadata = { title: "Responsible Play", description: "Eligibility and responsible participation." };

export default function ResponsiblePlayPage() {
  return (
    <ProsePage
      eyebrow="Responsible play"
      title={<>Play for the <em>discovery.</em></>}
      lead="Lychee is designed to be enjoyed in small, deliberate moments — never as a way to make money."
      draft={
        LIVE
          ? "Eligibility rules and protective measures below have not yet been confirmed by jurisdiction-specific legal review."
          : "Eligibility rules and protective measures below must be confirmed by jurisdiction-specific legal review before paid participation is enabled."
      }
    >
      <h2>Eligibility</h2>
      <ul>
        <li>Paid participation is only for adults (at least 18, or older where local law requires). You confirm this before your first paid pull; Lychee does not verify identity.</li>
        <li>Do not participate where paid randomised rewards are prohibited. It is your responsibility to know the law where you live.</li>
        <li>Lychee does not target minors and will not use imagery, language or channels aimed at them.</li>
      </ul>

      <h2>How Lychee is built to protect you</h2>
      <ul>
        <li><strong>One pull at a time.</strong> No auto-pull, no batch buying, no &ldquo;pull again&rdquo; triggered for you.</li>
        <li><strong>No pressure.</strong> No countdown timers, streaks, leaderboards, loss-chasing offers or near-miss animations.</li>
        <li><strong>Plain prices.</strong> The HYPE price and published odds are shown before every pull; dollar values are labelled as estimates.</li>
        <li><strong>Honest outcomes.</strong> The animation plays only after the result is final and never pretends you almost won something else.</li>
        <li><strong>Session spend shown.</strong> The review step shows how many paid pulls you have made and what you have spent this session.</li>
        <li><strong>Not yet available:</strong> account-level spending limits, cool-off periods and self-exclusion. If you need them, please don&rsquo;t play.</li>
      </ul>

      <h2>Keep it healthy</h2>
      <ul>
        <li>Only spend what you are comfortable losing entirely.</li>
        <li>Set a budget before you start, and stop when you reach it.</li>
        <li>Don&rsquo;t pull to win back what a previous pull didn&rsquo;t return.</li>
        <li>Take breaks. The garden will still be there.</li>
      </ul>

      <h2>If it stops being fun</h2>
      <p>If participation is affecting your finances, relationships or wellbeing, step away and talk to someone you trust. Free, confidential help is available from national gambling-support services in most countries — search for the support line in your region.</p>
    </ProsePage>
  );
}
