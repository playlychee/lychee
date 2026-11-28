"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { WagmiProvider } from "wagmi";
import { MotionConfig } from "motion/react";
import { TooltipProvider } from "@radix-ui/react-tooltip";
import { wagmiConfig } from "@/lib/blockchain/wagmi";
import "@/lib/blockchain/appkit";

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 15_000, refetchOnWindowFocus: false, retry: 1 } },
      }),
  );
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={client}>
        <MotionConfig reducedMotion="user">
          <TooltipProvider delayDuration={150}>{children}</TooltipProvider>
        </MotionConfig>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
