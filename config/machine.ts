/**
 * Machine configuration.
 *
 * The probabilities here are DEMO parameters. They are not approved real-money
 * odds. Production odds must come from the funded reward model, live inventory
 * and legal review — and are read from the deployed contract, not this file.
 */

export type Rarity = "common" | "rare" | "legendary";

export const RARITIES: Rarity[] = ["common", "rare", "legendary"];

export const RARITY_META: Record<Rarity, { label: string; bps: number; tone: string; description: string }> = {
  common: { label: "Common", bps: 7_000, tone: "var(--fg-1)", description: "Established tokens from across the garden." },
  rare: { label: "Rare", bps: 2_500, tone: "var(--crimson)", description: "Larger allocations of well-traded tokens." },
  legendary: { label: "Legendary", bps: 500, tone: "var(--gold)", description: "The deepest-rooted tokens of Elysium." },
};

export type AppMode = "demo" | "testnet" | "live";

const env = (k: string) => process.env[k];

export const APP_MODE: AppMode = (env("NEXT_PUBLIC_APP_MODE") as AppMode) ?? "demo";

/**
 * Paid pulls require ALL of the following and default to disabled:
 *  - NEXT_PUBLIC_PAID_PULLS_ENABLED=true
 *  - a deployed machine address
 *  - APP_MODE !== "demo"
 * Even then the contract itself must have paid pulls switched on by the admin.
 */
export const PAID_PULLS_ENABLED =
  env("NEXT_PUBLIC_PAID_PULLS_ENABLED") === "true" &&
  !!env("NEXT_PUBLIC_MACHINE_ADDRESS") &&
  APP_MODE !== "demo";

export const MACHINE_ADDRESS = (env("NEXT_PUBLIC_MACHINE_ADDRESS") || null) as `0x${string}` | null;

export const GENESIS = {
  id: "genesis",
  name: "The Genesis Machine",
  short: "Genesis",
  configVersion: 1,
  /** Explicit HYPE-denominated price. USD is only ever shown as an estimate. */
  priceHype: env("NEXT_PUBLIC_PULL_PRICE_HYPE") ?? "0.03",
  /** Target used to explain the price; never used for settlement. */
  targetUsd: 2,
  revealMs: 2600,
} as const;
