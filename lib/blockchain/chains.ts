import { defineChain } from "viem";
import { ACTIVE_NETWORK, NETWORKS, type NetworkConfig } from "@/config/network";

function toChain(n: NetworkConfig) {
  return defineChain({
    id: n.chainId,
    name: n.name,
    nativeCurrency: n.nativeCurrency,
    rpcUrls: { default: { http: [n.rpcUrl] } },
    blockExplorers: n.explorerUrl ? { default: { name: `${n.name} Explorer`, url: n.explorerUrl } } : undefined,
    testnet: n.testnet,
    contracts:
      n.key === "mainnet"
        ? { multicall3: { address: "0xcA11bde05977b3631167028862bE2a173976CA11" } }
        : undefined,
  });
}

export const elysium = toChain(NETWORKS.mainnet);
export const elysiumTestnet = toChain(NETWORKS.testnet);
export const activeChain = toChain(ACTIVE_NETWORK);
