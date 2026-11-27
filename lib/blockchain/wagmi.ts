import { createConfig, http } from "wagmi";
import { injected } from "wagmi/connectors";
import { activeChain } from "./chains";

/**
 * Wallet configuration.
 *
 * `injected()` plus wagmi's EIP-6963 multi-provider discovery surfaces every
 * installed browser wallet (MetaMask, Rabby, Coinbase Wallet extension, OKX, …)
 * without bundling vendor SDKs. WalletConnect can be added when a project ID is
 * provisioned — see DEPLOYMENT.md.
 */
export const wagmiConfig = createConfig({
  chains: [activeChain],
  connectors: [injected({ shimDisconnect: true })],
  multiInjectedProviderDiscovery: true,
  transports: { [activeChain.id]: http(undefined, { batch: true, retryCount: 2 }) },
  ssr: true,
});

declare module "wagmi" {
  interface Register {
    config: typeof wagmiConfig;
  }
}
