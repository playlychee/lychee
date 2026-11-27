import type { Metadata } from "next";
import { SectionHeader } from "@/components/lychee/section";
import { DemoHistory } from "@/components/machine/demo-history";
import { ActivityTable, LivePanel } from "@/components/markets/activity-feed";

export const metadata: Metadata = { title: "Activity", description: "Verifiable pull activity, read from onchain events." };

export default function ActivityPage() {
  return (
    <div className="page pt-12 sm:pt-16">
      <SectionHeader
        as="h1"
        eyebrow="Activity"
        title={<>Every pull leaves <em>a trace.</em></>}
        lead="Confirmed pulls from the Lychee machine contract, newest first. Each row links to its transaction on the Elysium explorer."
      />
      <div className="mt-10 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_320px]">
        <div>
          <h2 className="panel-title mb-3">Onchain · confirmed</h2>
          <ActivityTable limit={50} />
        </div>
        <LivePanel />
      </div>
      <div className="mt-16">
        <div className="mb-3 flex items-center gap-3">
          <h2 className="panel-title">Your demo pulls · this browser only</h2>
          <span className="tag border-gold/40 text-gold">Demo</span>
        </div>
        <DemoHistory limit={10} />
      </div>
    </div>
  );
}
