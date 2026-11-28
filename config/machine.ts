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

// NEXT_PUBLIC_* values must be referenced literally so Next.js can inline them into the
// browser bundle — a dynamic key lookup on process.env is always undefined client-side.
const PUBLIC = {
  APP_MODE: process.env.NEXT_PUBLIC_APP_MODE,
  PAID_PULLS_ENABLED: process.env.NEXT_PUBLIC_PAID_PULLS_ENABLED,
  MACHINE_ADDRESS: process.env.NEXT_PUBLIC_MACHINE_ADDRESS,
  PULL_PRICE_HYPE: process.env.NEXT_PUBLIC_PULL_PRICE_HYPE,
  RANDOMNESS_ADDRESS: process.env.NEXT_PUBLIC_RANDOMNESS_ADDRESS,
};

export const APP_MODE: AppMode = (["demo", "testnet", "live"].includes(PUBLIC.APP_MODE ?? "") ? PUBLIC.APP_MODE : "demo") as AppMode;

/**
 * Paid pulls require ALL of the following and default to disabled:
 *  - NEXT_PUBLIC_PAID_PULLS_ENABLED=true
 *  - a deployed machine address
 *  - APP_MODE !== "demo"
 * Even then the contract itself must have paid pulls switched on by the admin.
 */
export const PAID_PULLS_ENABLED =
  PUBLIC.PAID_PULLS_ENABLED === "true" &&
  !!PUBLIC.MACHINE_ADDRESS &&
  APP_MODE !== "demo";

export const MACHINE_ADDRESS = (/^0x[0-9a-fA-F]{40}$/.test(PUBLIC.MACHINE_ADDRESS ?? "") ? PUBLIC.MACHINE_ADDRESS : null) as `0x${string}` | null;

export const RANDOMNESS_ADDRESS = (/^0x[0-9a-fA-F]{40}$/.test(PUBLIC.RANDOMNESS_ADDRESS ?? "") ? PUBLIC.RANDOMNESS_ADDRESS : null) as `0x${string}` | null;

/**
 * True when this deployment offers real-money pulls. All product copy that describes
 * the launch state keys off this flag (and the live contract state) so the site never
 * claims to be a demo while money moves — or vice versa.
 */
export const LIVE = PAID_PULLS_ENABLED;

export const GENESIS = {
  id: "genesis",
  name: "The Genesis Machine",
  short: "Genesis",
  configVersion: 1,
  /** Explicit HYPE-denominated price. USD is only ever shown as an estimate. */
  priceHype: PUBLIC.PULL_PRICE_HYPE || "0.01",
  /** Target used to explain the price; never used for settlement. */
  targetUsd: 2,
  revealMs: 2600,
} as const;
