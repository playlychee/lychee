/**
 * Machine configuration. Lychee is live on Elysium mainnet; odds, price and inventory are
 * read from the deployed contract. The constants here are the published defaults the UI
 * shows before the contract has been read.
 */
import { ACTIVE_NETWORK } from "./network";

export type Rarity = "common" | "rare" | "legendary";

export const RARITIES: Rarity[] = ["common", "rare", "legendary"];

export const RARITY_META: Record<Rarity, { label: string; bps: number; tone: string; description: string }> = {
  common: { label: "Common", bps: 7_000, tone: "var(--fg-1)", description: "Established tokens from across the garden." },
  rare: { label: "Rare", bps: 2_500, tone: "var(--crimson)", description: "Larger allocations of well-traded tokens." },
  legendary: { label: "Legendary", bps: 500, tone: "var(--gold)", description: "The deepest-rooted tokens of Elysium." },
};

/**
 * The live mainnet deployment (2026-11-28). Public addresses, baked in so the site is live
 * without depending on hosting environment variables. Environment variables still override
 * them for testnets and local stacks.
 */
export const MAINNET_DEPLOYMENT = {
  machine: "0xA1F37C7508fe8313134F755F980B27eAA500b703",
  randomness: "0x74E67C6425CAcA33a682A3a77760b55Cacf17AD7",
  deployBlock: 12142727,
} as const;

// NEXT_PUBLIC_* values must be referenced literally so Next.js can inline them into the
// browser bundle — a dynamic key lookup on process.env is always undefined client-side.
const PUBLIC = {
  PAID_PULLS_ENABLED: process.env.NEXT_PUBLIC_PAID_PULLS_ENABLED,
  MACHINE_ADDRESS: process.env.NEXT_PUBLIC_MACHINE_ADDRESS,
  PULL_PRICE_HYPE: process.env.NEXT_PUBLIC_PULL_PRICE_HYPE,
  RANDOMNESS_ADDRESS: process.env.NEXT_PUBLIC_RANDOMNESS_ADDRESS,
  DEPLOY_BLOCK: process.env.NEXT_PUBLIC_MACHINE_DEPLOY_BLOCK,
};

const addr = (v: string | undefined) => (/^0x[0-9a-fA-F]{40}$/.test(v ?? "") ? (v as `0x${string}`) : null);
const onMainnet = ACTIVE_NETWORK.key === "mainnet";

export const MACHINE_ADDRESS: `0x${string}` | null = addr(PUBLIC.MACHINE_ADDRESS) ?? (onMainnet ? MAINNET_DEPLOYMENT.machine : null);
export const RANDOMNESS_ADDRESS: `0x${string}` | null = addr(PUBLIC.RANDOMNESS_ADDRESS) ?? (onMainnet ? MAINNET_DEPLOYMENT.randomness : null);
export const MACHINE_DEPLOY_BLOCK = BigInt(PUBLIC.DEPLOY_BLOCK || (onMainnet && !addr(PUBLIC.MACHINE_ADDRESS) ? MAINNET_DEPLOYMENT.deployBlock : 0));

/**
 * Paid pulls are offered whenever a machine is configured. The contract's own switch
 * (`paidPullsEnabled`), pause state and inventory are read live and gate every pull.
 * NEXT_PUBLIC_PAID_PULLS_ENABLED=false hides paid pulls entirely (maintenance).
 */
export const PAID_PULLS_ENABLED = !!MACHINE_ADDRESS && PUBLIC.PAID_PULLS_ENABLED !== "false";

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
