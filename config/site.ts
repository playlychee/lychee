export const SITE = {
  name: "Lychee",
  tagline: "The fruit of chance.",
  secondary: "One pull. A piece of Elysium.",
  description:
    "Lychee is an onchain gacha machine for discovering the tokens of Elysium. Open a capsule, reveal a reward, and inspect every outcome.",
  url: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  /** Set NEXT_PUBLIC_X_URL once the official account exists. Hidden when unset. */
  xUrl: process.env.NEXT_PUBLIC_X_URL ?? null,
} as const;

export const NAV = [
  { href: "/", label: "Explore" },
  { href: "/play", label: "Play" },
  { href: "/pool", label: "Reward Pool" },
  { href: "/activity", label: "Activity" },
  { href: "/fairness", label: "Fairness" },
  { href: "/docs", label: "Docs" },
] as const;

/** External links. Each was checked to resolve on 2026-11-27. No partnership implied. */
export const EXTERNAL = {
  elysium: "https://elysium.kinetiq.xyz/",
  elysiumDocs: "https://elysium.kinetiq.xyz/docs/connecting-to-elysium",
  bridge: "https://elysium.kinetiq.xyz/bridge",
  explorer: "https://elysium.kinetiq.xyz/explorer",
  montra: "https://montramarkets.xyz/",
  montraToken: (addr: string) => `https://montramarkets.xyz/token/${addr}`,
} as const;

/**
 * The Lychee token. Verified onchain 2026-11-29 (Elysium 99901): name "Lychee", symbol "LYCHEE",
 * 18 decimals; its Montra token page resolves. Address supplied by the project owner (NETWORK.md).
 */
export const LYCHEE_TOKEN = {
  symbol: "LYCHEE",
  name: "Lychee",
  address: "0x4d853f4434ff5177de363413e3723dcd3ec4e8db",
  buyUrl: EXTERNAL.montraToken("0x4d853f4434ff5177de363413e3723dcd3ec4e8db"),
} as const;

export const FOOTER = [
  {
    title: "Lychee",
    links: [
      { href: "/", label: "Explore" },
      { href: "/play", label: "Play" },
      { href: "/pool", label: "Reward Pool" },
      { href: "/portfolio", label: "Portfolio" },
    ],
  },
  {
    title: "Transparency",
    links: [
      { href: "/activity", label: "Activity" },
      { href: "/fairness", label: "Fairness" },
      { href: "/fairness#contracts", label: "Contracts" },
      { href: "/docs", label: "Documentation" },
    ],
  },
  {
    title: "Ecosystem",
    links: [
      { href: EXTERNAL.elysium, label: "Elysium", external: true },
      { href: EXTERNAL.montra, label: "Montra Markets", external: true },
      { href: EXTERNAL.bridge, label: "Bridge", external: true },
      { href: EXTERNAL.explorer, label: "Explorer", external: true },
    ],
  },
  {
    title: "Information",
    links: [
      { href: "/about", label: "About" },
      { href: "/faq", label: "FAQ" },
      { href: "/legal/terms", label: "Terms" },
      { href: "/legal/privacy", label: "Privacy" },
      { href: "/legal/responsible-play", label: "Responsible Play" },
    ],
  },
] as const;
