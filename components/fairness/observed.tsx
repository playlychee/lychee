"use client";

import { RARITY_META, RARITIES, type Rarity } from "@/config/machine";
import { useActivity } from "@/components/markets/activity-feed";
import { RARITY_NAME } from "@/lib/fairness/onchain";
import { formatInt } from "@/lib/utils";

/** Observed rarity distribution of recent confirmed onchain pulls vs the published odds. */
export function RarityBreakdownLive() {
  const { data, isLoading } = useActivity();
  const events = data?.status === "ok" ? data.events : [];
  const counts: Record<Rarity, number> = { legendary: 0, rare: 0, common: 0 };
  for (const e of events) counts[RARITY_NAME[e.rarity] ?? "common"]++;
  const n = events.length;
  return (
    <div>
      <div className="mb-3 flex items-center gap-3">
        <span className="panel-title">Observed · recent onchain pulls</span>
        <span className="tag border-up/40 text-up">Onchain</span>
      </div>
      <div className="card overflow-hidden">
        <table className="w-full text-[13.5px]">
          <thead>
            <tr className="border-b border-line text-left">
              {["Rarity", "Published", "Observed", "Pulls"].map((h) => (
                <th key={h} scope="col" className="h-9 px-5 font-normal t-caption">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...RARITIES].reverse().map((r) => (
              <tr key={r} className="h-11 border-b border-line/60 last:border-0">
                <td className="px-5" style={{ color: r === "common" ? "var(--fg)" : RARITY_META[r].tone }}>{RARITY_META[r].label}</td>
                <td className="num px-5">{(RARITY_META[r].bps / 100).toFixed(2)}%</td>
                <td className="num px-5">{isLoading ? "…" : n ? `${((counts[r] / n) * 100).toFixed(1)}%` : "—"}</td>
                <td className="num px-5">{isLoading ? "…" : formatInt(counts[r])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="t-caption mt-2">
        {data?.status === "unavailable"
          ? "Onchain history is unavailable right now — the RPC didn't respond."
          : n === 0
            ? "No settled pulls yet. This fills in from PullSettled events as soon as people pull."
            : `Across the latest ${formatInt(n)} settled pulls. Small samples drift from the published odds; that is expected.`}
      </p>
    </div>
  );
}
