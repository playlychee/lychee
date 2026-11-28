import { http } from "wagmi";
import { WagmiAdapter } from "@reown/appkit-adapter-wagmi";
import type { AppKitNetwork } from "@reown/appkit/networks";
import { activeChain } from "./chains";

/**
 * Wallet configuration — Reown AppKit (WalletConnect) on top of wagmi.
 *
 * AppKit's adapter builds the wagmi config with injected / EIP-6963 browser
 * wallets plus WalletConnect for mobile and QR wallets. The project ID is a
 * public identifier (it ships in browser code either way); domains allowed to
 * use it are managed in the Reown dashboard.
 */
export const REOWN_PROJECT_ID = process.env.NEXT_PUBLIC_REOWN_PROJECT_ID || "c84b662a78b789789e6f38b587cc1a50";

export const appKitNetworks: [AppKitNetwork, ...AppKitNetwork[]] = [activeChain];

export const wagmiAdapter = new WagmiAdapter({
  projectId: REOWN_PROJECT_ID,
  networks: appKitNetworks,
  transports: { [activeChain.id]: http(undefined, { batch: true, retryCount: 2 }) },
  ssr: true,
});

export const wagmiConfig = wagmiAdapter.wagmiConfig;

declare module "wagmi" {
  interface Register {
    config: typeof wagmiConfig;
  }
}
