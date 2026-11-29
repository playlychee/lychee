"use client";

import { ArrowUpRight, Check, Copy } from "lucide-react";
import { useState } from "react";
import { LYCHEE_TOKEN } from "@/config/site";
import { cn, shortAddress } from "@/lib/utils";

const TICKER = `$${LYCHEE_TOKEN.symbol}`;

function useCopy() {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard?.writeText(LYCHEE_TOKEN.address).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    });
  };
  return { copied, copy };
}

/** Compact $LYCHEE contract chip for the header: ticker, short CA (when there's room), copy, buy. */
export function TokenChip({ className }: { className?: string }) {
  const { copied, copy } = useCopy();
  return (
    <div className={cn("flex h-8 items-stretch border border-line-2 bg-bg-1 text-[12px]", className)} style={{ borderRadius: 2 }}>
      <button
        type="button"
        onClick={copy}
        title={`Copy ${TICKER} contract address ${LYCHEE_TOKEN.address}`}
        aria-label={copied ? "Contract address copied" : `Copy ${TICKER} contract address`}
        className="flex items-center gap-2 px-2.5 text-fg-1 transition-colors hover:bg-bg-2 hover:text-fg"
      >
        <span className="num font-medium text-crimson">{TICKER}</span>
        <span className="num hidden text-fg-2 md:inline lg:hidden xl:inline">CA {shortAddress(LYCHEE_TOKEN.address, 6, 4)}</span>
        {copied ? <Check size={13} className="text-up" aria-hidden /> : <Copy size={13} className="text-fg-3" aria-hidden />}
      </button>
      <a
        href={LYCHEE_TOKEN.buyUrl}
        target="_blank"
        rel="noreferrer"
        className="flex items-center gap-1 border-l border-line-2 px-2.5 font-medium text-fg transition-colors hover:bg-bg-2"
        aria-label={`Buy ${TICKER} on Montra (opens in a new tab)`}
      >
        Buy
        <ArrowUpRight size={12} aria-hidden />
      </a>
      <span className="sr-only" aria-live="polite">
        {copied ? "Copied" : ""}
      </span>
    </div>
  );
}

/** Full contract address with copy and buy actions — footer and mobile menu. */
export function TokenPanel({ className }: { className?: string }) {
  const { copied, copy } = useCopy();
  return (
    <div className={cn("border border-white/10 bg-bg/60 p-4", className)} style={{ borderRadius: 2 }}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="t-label text-fg-2">{TICKER} contract address</span>
        <span className="num text-[11px] text-fg-3">Elysium</span>
      </div>
      <button
        type="button"
        onClick={copy}
        title="Copy contract address"
        className="num mt-2 flex w-full items-start gap-2 text-left text-[12.5px] leading-[18px] text-fg transition-colors hover:text-fg-1"
      >
        <span className="min-w-0 flex-1 break-all">{LYCHEE_TOKEN.address}</span>
        {copied ? <Check size={14} className="mt-0.5 shrink-0 text-up" aria-hidden /> : <Copy size={14} className="mt-0.5 shrink-0 text-fg-2" aria-hidden />}
        <span className="sr-only">{copied ? "Copied" : "Copy contract address"}</span>
      </button>
      <a href={LYCHEE_TOKEN.buyUrl} target="_blank" rel="noreferrer" className="btn btn-primary btn-sm mt-3 w-full justify-center">
        Buy {TICKER} on Montra
        <ArrowUpRight size={13} aria-hidden />
      </a>
    </div>
  );
}
