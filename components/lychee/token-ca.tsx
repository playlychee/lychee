"use client";

import { ArrowUpRight, Check, Copy } from "lucide-react";
import { useState } from "react";
import { LYCHEE_TOKEN } from "@/config/site";
import { cn } from "@/lib/utils";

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

/** Hero banner: the full $LYCHEE contract address, large enough to read, with copy and buy. */
export function TokenBanner({ className }: { className?: string }) {
  const { copied, copy } = useCopy();
  return (
    <div className={cn("border border-gold/30 bg-bg/60 p-4 backdrop-blur-sm sm:p-5", className)} style={{ borderRadius: 2 }}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="eyebrow text-fg-1">
          <span className="text-crimson">{TICKER}</span> · Contract address
        </span>
        <span className="num text-[11px] text-fg-2">Elysium</span>
      </div>
      <button
        type="button"
        onClick={copy}
        title="Copy contract address"
        className="num mt-3 flex min-h-11 w-full items-center gap-3 border border-line-2 bg-bg-1 px-3.5 py-2 text-left text-[13px] text-fg transition-colors hover:border-fg-3 sm:text-[14px]"
        style={{ borderRadius: 2 }}
      >
        <span className="min-w-0 flex-1 break-all">{LYCHEE_TOKEN.address}</span>
        <span className="flex shrink-0 items-center gap-1.5 text-[11.5px] text-fg-2">
          {copied ? <Check size={15} className="text-up" aria-hidden /> : <Copy size={15} aria-hidden />}
          <span className="hidden sm:inline">{copied ? "Copied" : "Copy"}</span>
        </span>
      </button>
      <a href={LYCHEE_TOKEN.buyUrl} target="_blank" rel="noreferrer" className="btn btn-primary mt-2.5 min-h-11 w-full justify-center sm:w-auto">
        Buy {TICKER} on Montra
        <ArrowUpRight size={14} aria-hidden />
      </a>
      <span className="sr-only" aria-live="polite">
        {copied ? "Contract address copied" : ""}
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
