import type { Rarity } from "@/config/machine";
import type { RegistryToken } from "@/config/tokens";

export type Filter = "all" | Rarity | "available" | "unavailable";

export function filterTokens(tokens: RegistryToken[], filter: Filter, query: string, inv: Record<string, number>) {
  const q = query.trim().toLowerCase();
  return tokens.filter((t) => {
    const left = inv[t.address.toLowerCase()] ?? 0;
    if (filter === "available" && left <= 0) return false;
    if (filter === "unavailable" && left > 0) return false;
    if ((filter === "common" || filter === "rare" || filter === "legendary") && t.rarity !== filter) return false;
    if (!q) return true;
    return t.symbol.toLowerCase().includes(q) || t.name.toLowerCase().includes(q) || t.address.toLowerCase().includes(q);
  });
}
