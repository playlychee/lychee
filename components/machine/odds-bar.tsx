import { RARITY_META, type Rarity } from "@/config/machine";
import { cn } from "@/lib/utils";

const ORDER: Rarity[] = ["common", "rare", "legendary"];
const FILL: Record<Rarity, string> = {
  common: "linear-gradient(180deg,#5d625b,#41463f)",
  rare: "linear-gradient(180deg,#b84651,#7c2a33)",
  legendary: "linear-gradient(180deg,#cdb685,#8f7a50)",
};

export function OddsBar({ className, showLabels = true, height = 6, bps }: { className?: string; showLabels?: boolean; height?: number; bps?: Record<Rarity, number> }) {
  const b = (r: Rarity) => (bps ? bps[r] : RARITY_META[r].bps);
  return (
    <div className={cn("w-full", className)}>
      <div className="flex w-full gap-[2px]" style={{ height }} role="img" aria-label={`Published odds: Common ${b("common") / 100}%, Rare ${b("rare") / 100}%, Legendary ${b("legendary") / 100}%`}>
        {ORDER.map((r) => (
          <div key={r} style={{ width: `${b(r) / 100}%`, background: FILL[r], borderRadius: 1 }} />
        ))}
      </div>
      {showLabels && (
        <div className="mt-2 flex w-full gap-[2px]">
          {ORDER.map((r) => (
            <div key={r} style={{ width: `${b(r) / 100}%` }} className="min-w-0">
              <div className={cn("flex items-baseline gap-1.5 text-[12px]", r === "legendary" && "justify-end")}>
                {r !== "legendary" && <span className="text-fg-1">{RARITY_META[r].label}</span>}
                <span className="num text-fg">{(b(r) / 100).toFixed(b(r) % 100 ? 2 : 0)}%</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export const RARITY_SWATCH = FILL;
