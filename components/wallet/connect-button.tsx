"use client";

import * as Dialog from "@radix-ui/react-dialog";
import * as Dropdown from "@radix-ui/react-dropdown-menu";
import { AlertTriangle, Check, ChevronDown, Copy, ExternalLink, LogOut, Wallet, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useBalance, useConnect, useConnection, useDisconnect, useSwitchChain } from "wagmi";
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
  return msg ? msg.split("\n")[0] : "Something went wrong talking to your wallet.";
}

export function ConnectButton({ className, size = "sm" }: { className?: string; size?: "sm" | "md" }) {
  const mounted = useMounted();
  const { address, isConnected, chainId, status, connector } = useConnection();
  const [open, setOpen] = useState(false);

  if (!mounted || status === "reconnecting") {
    return (
      <button className={cn("btn btn-secondary", size === "sm" && "btn-sm", "min-w-[132px]", className)} disabled aria-busy>
        <Wallet size={14} aria-hidden /> Wallet
      </button>
    );
  }

  if (!isConnected || !address) {
    return (
      <>
        <button className={cn("btn btn-primary", size === "sm" && "btn-sm", "min-w-[132px]", className)} onClick={() => setOpen(true)}>
          Connect wallet
        </button>
        <ConnectDialog open={open} onOpenChange={setOpen} />
      </>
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

export function ConnectDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { connectors, connect, isPending, error, variables, reset } = useConnect();
  const { isConnected } = useConnection();

  useEffect(() => {
    if (isConnected) onOpenChange(false);
  }, [isConnected, onOpenChange]);

  // Prefer EIP-6963 announced wallets; hide the generic fallback when real ones exist.
  const announced = connectors.filter((c) => c.id !== "injected");
  const list = announced.length ? announced : connectors;

  return (
    <Dialog.Root open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) reset(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px]" />
        <Dialog.Content
          className="fixed left-1/2 top-1/2 z-50 w-[min(420px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 border border-line-2 bg-bg-1 shadow-2xl shadow-black"
          style={{ borderRadius: 2 }}
        >
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <Dialog.Title className="t-subtitle">Connect a wallet</Dialog.Title>
            <Dialog.Close className="btn btn-ghost btn-sm -mr-2" aria-label="Close">
              <X size={16} />
            </Dialog.Close>
          </div>
          <Dialog.Description className="px-5 pt-4 t-label">
            Lychee runs on {ACTIVE_NETWORK.name} (chain {ACTIVE_NETWORK.chainId}). Connecting only shares your public address. Lychee never asks for a seed phrase or private key.
          </Dialog.Description>
          <ul className="flex flex-col gap-1.5 p-5">
            {list.map((c) => {
              const pending = isPending && variables?.connector && "id" in variables.connector && variables.connector.id === c.id;
              return (
                <li key={c.uid}>
                  <button
                    className="flex h-12 w-full items-center gap-3 border border-line px-3.5 text-left text-[14px] transition-colors hover:border-line-2 hover:bg-bg-2 disabled:opacity-60"
                    style={{ borderRadius: 2 }}
                    disabled={isPending}
                    onClick={() => connect({ connector: c, chainId: activeChain.id })}
                  >
                    {c.icon ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={c.icon} alt="" width={22} height={22} className="rounded-[3px]" />
                    ) : (
                      <Wallet size={18} className="text-fg-1" aria-hidden />
                    )}
                    <span className="flex-1">{c.id === "injected" ? "Browser wallet" : c.name}</span>
                    {pending && <span className="t-caption">Check wallet…</span>}
                  </button>
                </li>
              );
            })}
          </ul>
          {error && (
            <p role="alert" className="mx-5 mb-4 border border-crimson/40 bg-crimson/10 px-3 py-2.5 text-[13px] text-fg" style={{ borderRadius: 2 }}>
              {friendlyWalletError(error)}
            </p>
          )}
          {list.length === 1 && list[0].id === "injected" && (
            <p className="px-5 pb-5 t-caption">
              No wallet extension announced itself. Install an EVM wallet such as MetaMask or Rabby, then add Elysium (chain ID {ACTIVE_NETWORK.chainId}). The demo machine works without a wallet.
            </p>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
