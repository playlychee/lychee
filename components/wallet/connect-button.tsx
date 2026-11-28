"use client";

import * as Dropdown from "@radix-ui/react-dropdown-menu";
import { AlertTriangle, Check, ChevronDown, Copy, ExternalLink, LogOut, Wallet } from "lucide-react";
import { useState } from "react";
import { openConnectModal } from "@/lib/blockchain/appkit";
import { useBalance, useConnection, useDisconnect, useSwitchChain } from "wagmi";
import { formatUnits } from "viem";
import { ACTIVE_NETWORK, explorerAddress } from "@/config/network";
import { activeChain } from "@/lib/blockchain/chains";
import { useMounted } from "@/hooks/use-mounted";
import { cn, formatNumber, shortAddress } from "@/lib/utils";

export function friendlyWalletError(e: unknown): string {
  const msg = (e as { shortMessage?: string; message?: string })?.shortMessage ?? (e as Error)?.message ?? "";
  if (/reject|denied|cancel/i.test(msg)) return "Request declined in your wallet. Nothing was changed.";
  if (/already pending/i.test(msg)) return "Your wallet already has a pending request. Open it to continue.";
  if (/unrecognized chain|4902|not been added/i.test(msg)) return "Your wallet doesn't know Elysium yet. Approve the network addition in your wallet.";
  if (/provider not found|connector not found/i.test(msg)) return "No browser wallet detected.";
  if (/RPC Request failed|HTTP request failed|rate limit|429/i.test(msg)) return "The Elysium network is busy right now. Try again in a moment.";
  return msg ? msg.split("\n")[0] : "Something went wrong talking to your wallet.";
}

export function ConnectButton({ className, size = "sm" }: { className?: string; size?: "sm" | "md" }) {
  const mounted = useMounted();
  const { address, isConnected, chainId, status, connector } = useConnection();

  if (!mounted || status === "reconnecting") {
    return (
      <button className={cn("btn btn-secondary", size === "sm" && "btn-sm", "min-w-[132px]", className)} disabled aria-busy>
        <Wallet size={14} aria-hidden /> Wallet
      </button>
    );
  }

  if (!isConnected || !address) {
    return (
      <button className={cn("btn btn-primary", size === "sm" && "btn-sm", "min-w-[132px]", className)} onClick={openConnectModal}>
        Connect wallet
      </button>
    );
  }

  const wrongNetwork = chainId !== activeChain.id;
  return <AccountMenu address={address} wrongNetwork={wrongNetwork} connectorName={connector?.name} size={size} className={className} />;
}

function AccountMenu({ address, wrongNetwork, connectorName, size, className }: { address: `0x${string}`; wrongNetwork: boolean; connectorName?: string; size: "sm" | "md"; className?: string }) {
  const { disconnect } = useDisconnect();
  const { switchChain, isPending, error } = useSwitchChain();
  const bal = useBalance({ address, chainId: activeChain.id, query: { enabled: !wrongNetwork, refetchInterval: 20_000 } });
  const [copied, setCopied] = useState(false);
  const link = explorerAddress(address);

  if (wrongNetwork) {
    return (
      <div className="flex flex-col items-end">
        <button
          className={cn("btn btn-secondary", size === "sm" && "btn-sm", "border-crimson/60 text-fg", className)}
          onClick={() => switchChain({ chainId: activeChain.id })}
          disabled={isPending}
        >
          <AlertTriangle size={14} className="text-crimson" aria-hidden />
          {isPending ? "Check wallet…" : `Switch to ${ACTIVE_NETWORK.name}`}
        </button>
        {error && <span role="alert" className="sr-only">{friendlyWalletError(error)}</span>}
      </div>
    );
  }

  return (
    <Dropdown.Root>
      <Dropdown.Trigger asChild>
        <button className={cn("btn btn-secondary", size === "sm" && "btn-sm", "gap-2", className)} aria-label={`Wallet ${address}`}>
          <span className="h-1.5 w-1.5 rounded-full bg-up" aria-hidden />
          <span className="num text-[12.5px]">{shortAddress(address, 6, 4)}</span>
          <ChevronDown size={13} className="text-fg-2" aria-hidden />
        </button>
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content align="end" sideOffset={8} className="z-50 w-[260px] border border-line-2 bg-bg-1 p-1.5 shadow-2xl shadow-black/60" style={{ borderRadius: 2 }}>
          <div className="px-2.5 pb-2.5 pt-2">
            <div className="panel-title">Connected{connectorName ? ` · ${connectorName}` : ""}</div>
            <div className="num mt-1.5 text-[13px] text-fg">{shortAddress(address, 10, 8)}</div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="t-caption">Balance</span>
              <span className="num text-[13px]">
                {bal.isLoading ? "…" : bal.data ? `${formatNumber(Number(formatUnits(bal.data.value, bal.data.decimals)), 5)} HYPE` : bal.isError ? "RPC unavailable" : "—"}
              </span>
            </div>
          </div>
          <div className="rule my-1" />
          <Dropdown.Item
            className="flex h-9 cursor-pointer items-center gap-2.5 px-2.5 text-[13px] text-fg-1 outline-none data-[highlighted]:bg-bg-3 data-[highlighted]:text-fg"
            onSelect={(e) => {
              e.preventDefault();
              navigator.clipboard?.writeText(address);
              setCopied(true);
              setTimeout(() => setCopied(false), 1400);
            }}
          >
            {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copied" : "Copy address"}
          </Dropdown.Item>
          {link && (
            <Dropdown.Item asChild className="flex h-9 cursor-pointer items-center gap-2.5 px-2.5 text-[13px] text-fg-1 outline-none data-[highlighted]:bg-bg-3 data-[highlighted]:text-fg">
              <a href={link} target="_blank" rel="noreferrer">
                <ExternalLink size={14} /> View on explorer
              </a>
            </Dropdown.Item>
          )}
          <Dropdown.Item asChild className="flex h-9 cursor-pointer items-center gap-2.5 px-2.5 text-[13px] text-fg-1 outline-none data-[highlighted]:bg-bg-3 data-[highlighted]:text-fg">
            <a href="/portfolio">
              <Wallet size={14} /> Portfolio
            </a>
          </Dropdown.Item>
          <Dropdown.Item
            className="flex h-9 cursor-pointer items-center gap-2.5 px-2.5 text-[13px] text-fg-1 outline-none data-[highlighted]:bg-bg-3 data-[highlighted]:text-fg"
            onSelect={() => disconnect()}
          >
            <LogOut size={14} /> Disconnect
          </Dropdown.Item>
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  );
}
