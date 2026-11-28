/**
 * Elysium network configuration.
 *
 * Every value below was verified on 2026-11-27 — see NETWORK.md for sources and
 * the raw RPC responses. Environment variables may override them, but the app
 * refuses to treat a network as Elysium unless the RPC reports the expected
 * chain ID (see lib/blockchain/health.ts).
 */

export type NetworkKey = "mainnet" | "testnet" | "local";

export interface NetworkConfig {
  key: NetworkKey;
  name: string;
  chainId: number;
  /** Public read RPC. Shared and rate-limited; use a provider for production. */
  rpcUrl: string;
  explorerUrl: string | null;
  /** Explorer path patterns. Address pages are documented; tx pages follow the
   *  standard Blockscout-style pattern but could not be fetched (bot check). */
  explorerAddressPath: string;
  explorerTxPath: string;
  parentChainId: number | null;
  parentChainName: string | null;
  nativeCurrency: { name: string; symbol: string; decimals: number };
  testnet: boolean;
}

// Literal references so Next.js inlines them into the browser bundle (dynamic lookups are undefined client-side).
const PUBLIC = {
  NETWORK: process.env.NEXT_PUBLIC_NETWORK,
  RPC_URL: process.env.NEXT_PUBLIC_ELYSIUM_RPC_URL,
  EXPLORER_URL: process.env.NEXT_PUBLIC_EXPLORER_URL,
};

export const NETWORKS: Record<NetworkKey, NetworkConfig> = {
  mainnet: {
    key: "mainnet",
    name: "Elysium",
    chainId: 99901,
    rpcUrl: "https://rpc.elysium.kinetiq.xyz",
    explorerUrl: "https://elysium.kinetiq.xyz",
    explorerAddressPath: "/address/",
    explorerTxPath: "/tx/",
    parentChainId: 999,
    parentChainName: "HyperEVM",
    nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 },
    testnet: false,
  },
  testnet: {
    key: "testnet",
    name: "Elysium Testnet",
    chainId: 99801,
    rpcUrl: "https://testnet-rpc.elysium.kinetiq.xyz",
    explorerUrl: "https://elysium.kinetiq.xyz/testnet-explorer",
    explorerAddressPath: "/address/",
    explorerTxPath: "/tx/",
    parentChainId: 998,
    parentChainName: "HyperEVM Testnet",
    nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 },
    testnet: true,
  },
  local: {
    key: "local",
    name: "Local Anvil",
    chainId: 31337,
    rpcUrl: "http://127.0.0.1:8545",
    explorerUrl: null,
    explorerAddressPath: "/address/",
    explorerTxPath: "/tx/",
    parentChainId: null,
    parentChainName: null,
    nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 },
    testnet: true,
  },
};

const selected: NetworkKey = PUBLIC.NETWORK === "testnet" || PUBLIC.NETWORK === "local" ? PUBLIC.NETWORK : "mainnet";

export const ACTIVE_NETWORK: NetworkConfig = {
  ...(NETWORKS[selected] ?? NETWORKS.mainnet),
  ...(PUBLIC.RPC_URL ? { rpcUrl: PUBLIC.RPC_URL } : {}),
  ...(PUBLIC.EXPLORER_URL ? { explorerUrl: PUBLIC.EXPLORER_URL } : {}),
};

/** Verified HyperEVM-side contracts for the Elysium rollup (informational). */
export const ELYSIUM_PARENT_CONTRACTS = {
  inbox: "0xce59f8B65ad41C9DAE4c07A0571a39824bD92cff",
  rollup: "0x508C173dFe5F737B3493195Bf785d71fA76fD217",
  bridge: "0x503D572157113fAaaD4DbeD2647Bb10b949216B6",
  outbox: "0xeC6B106DfA14428FE5Eec2a4065a7be599f02728",
} as const;

/** Verified canonical deployments on Elysium mainnet. */
export const ELYSIUM_CANONICAL = {
  multicall3: "0xcA11bde05977b3631167028862bE2a173976CA11",
  whype: "0xbA876237B0F021A6c6D852d6c26E107997cC5E81",
  usdc: "0xb47c4C8F73F009CC0C0d3f92B388d13E293F0B65",
  permit2: "0x000000000022D473030F116dDEE9F6B43aC78BA3",
} as const;

export function explorerTx(hash: string, net: NetworkConfig = ACTIVE_NETWORK) {
  return net.explorerUrl ? `${net.explorerUrl}${net.explorerTxPath}${hash}` : null;
}

export function explorerAddress(addr: string, net: NetworkConfig = ACTIVE_NETWORK) {
  return net.explorerUrl ? `${net.explorerUrl}${net.explorerAddressPath}${addr}` : null;
}
