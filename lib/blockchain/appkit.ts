"use client";

import { createAppKit } from "@reown/appkit/react";
import { activeChain } from "./chains";
import { appKitNetworks, REOWN_PROJECT_ID, wagmiAdapter } from "./wagmi";

/**
 * Reown AppKit modal — the wallet picker behind every "Connect wallet" button.
 * Created once, in the browser only (never during server prerendering).
 * Extras that don't apply to Elysium or that would add data flows
 * (email/social embedded wallets, swaps, onramp, Reown analytics, activity
 * history) are switched off.
 */
const origin =
  typeof window !== "undefined"
    ? window.location.origin
    : "https://lychee.money";

/** Opens the Reown connect modal. */
export function openConnectModal() {
  void appKit?.open({ view: "Connect" });
}

export const appKit =
  typeof window === "undefined"
    ? undefined
    : createAppKit({
        adapters: [wagmiAdapter],
        projectId: REOWN_PROJECT_ID,
        networks: appKitNetworks,
        defaultNetwork: activeChain,
        allowUnsupportedChain: false,
        metadata: {
          name: "Lychee",
          description:
            "An onchain gacha machine for discovering the tokens of Elysium.",
          url: origin,
          icons: [`${origin}/icon.png`],
        },
        features: {
          email: false,
          socials: false,
          swaps: false,
          onramp: false,
          send: false,
          receive: false,
          history: false,
          analytics: false,
        },
        termsConditionsUrl: `${origin}/legal/terms`,
        privacyPolicyUrl: `${origin}/legal/privacy`,
        themeMode: "dark",
        themeVariables: {
          "--apkt-accent": "#b84651",
          "--apkt-color-mix": "#080909",
          "--apkt-color-mix-strength": 20,
          "--apkt-border-radius-master": "1px",
          "--apkt-font-family":
            "var(--font-inter), ui-sans-serif, system-ui, sans-serif",
          "--apkt-z-index": 60,
        },
      });
