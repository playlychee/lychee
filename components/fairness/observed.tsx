"use client";

import { useDemoState } from "@/hooks/use-demo-machine";
import { useMounted } from "@/hooks/use-mounted";
import { RarityBreakdown } from "@/components/machine/demo-history";

/** Historical results: observed demo distribution vs published odds (onchain history appears on /activity). */
export function RarityBreakdownLive() {
  const mounted = useMounted();
  const s = useDemoState();
  const pulls = mounted && s ? s.pulls : [];
  return (
    <div>
      <div className="mb-3 flex items-center gap-3">
        <span className="panel-title">Historical results · your demo pulls</span>
        <span className="tag border-gold/40 text-gold">Demo</span>
      </div>
      <RarityBreakdown pulls={pulls} />
      <p className="t-caption mt-2">
        {pulls.length < 50
          ? "Small samples drift from the published odds; that is expected."
          : `Across ${pulls.length} pulls in this browser.`}{" "}
        Confirmed onchain history appears on the Activity page once a machine is live.
      </p>
    </div>
  );
}
