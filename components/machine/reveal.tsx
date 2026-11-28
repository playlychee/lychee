"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { ArrowUpRight, Check, RotateCcw, ShieldCheck } from "lucide-react";
import { useId } from "react";
import { RARITY_META, type Rarity } from "@/config/machine";
import { explorerTx } from "@/config/network";
import { EXTERNAL } from "@/config/site";
import type { MarketToken } from "@/lib/market-data/types";
import { cn, formatInt, formatUsd } from "@/lib/utils";
import { TokenAvatar } from "@/components/markets/token-avatar";
import { CAPSULE_BAND, CapsuleDefs } from "./capsule";

function CapsuleHalves({ rarity, open }: { rarity: Rarity; open: boolean }) {
  const id = useId().replace(/:/g, "");
  const reduce = useReducedMotion();
  const b = CAPSULE_BAND[rarity];
  const r = 54;
  const half = (top: boolean) => (
    <g>
      <clipPath id={`${id}-${top ? "t" : "b"}`}>
        <rect x={-r - 2} y={top ? -r - 2 : 0} width={r * 2 + 4} height={r + 2} />
      </clipPath>
      <g clipPath={`url(#${id}-${top ? "t" : "b"})`}>
        <circle r={r} fill={`url(#${id}-skin)`} />
        <circle r={r} fill={`url(#${id}-tub)`} />
        <circle r={r} fill={`url(#${id}-shade)`} />
        <rect x={-r} y={top ? -r * 0.1 : 0} width={r * 2} height={r * 0.1} fill={b.band} />
      </g>
      {/* inner cavity rim, visible once open */}
      <ellipse cx={0} cy={0} rx={r} ry={open ? 7 : 0.01} fill={top ? "#2a0c11" : "#1a0709"} stroke={b.band} strokeWidth={1.2} />
    </g>
  );
  return (
    <svg viewBox="-80 -110 160 220" className="h-[220px] w-[160px] overflow-visible" aria-hidden>
      <CapsuleDefs prefix={id} />
      {b.glow && (
        <motion.circle r={70} fill={b.glow} initial={{ opacity: 0 }} animate={{ opacity: open ? 0.16 : 0.06 }} transition={{ duration: 0.6 }} />
      )}
      <motion.g animate={open && !reduce ? { y: -34, rotate: -14 } : { y: 0, rotate: 0 }} transition={{ type: "spring", stiffness: 180, damping: 16 }} style={{ transformOrigin: "-54px 0px" }}>
        {half(true)}
      </motion.g>
      <motion.g animate={open && !reduce ? { y: 18 } : { y: 0 }} transition={{ type: "spring", stiffness: 180, damping: 18 }}>
        {half(false)}
      </motion.g>
      <ellipse cx={-18} cy={-24} rx={14} ry={8} transform="rotate(-30 -18 -24)" fill="#f6e9e2" opacity={open ? 0 : 0.18} />
    </svg>
  );
}

/** What the reveal overlay shows — produced by either the demo or an onchain settlement. */
export interface RevealResult {
  id: string;
  kind: "demo" | "onchain";
  rarity: Rarity;
  token: string;
  symbol: string;
  name: string;
  /** Human-readable token amount (already scaled by decimals). */
  quantity: number;
  settleTx?: `0x${string}`;
  requestTx?: `0x${string}`;
}

export interface ClaimState {
  state: "idle" | "signing" | "pending" | "done" | "error";
  tx?: `0x${string}`;
  error?: string;
}

export function Reveal({
  result,
  phase,
  market,
  hypeUsd,
  onClose,
  onSkip,
  onClaim,
  claim,
}: {
  result: RevealResult | null;
  phase: string;
  market?: MarketToken;
  hypeUsd?: number | null;
  onClose: () => void;
  onSkip: () => void;
  onClaim?: () => void;
  claim?: ClaimState | null;
}) {
  const show = !!result && (phase === "opening" || phase === "revealed");
  const revealed = phase === "revealed";
  const est = market?.priceUsd != null && result ? market.priceUsd * result.quantity : null;
  const meta = result ? RARITY_META[result.rarity] : null;
  const onchain = result?.kind === "onchain";
  const settleUrl = result?.settleTx ? explorerTx(result.settleTx) : null;

  return (
    <AnimatePresence>
      {show && result && meta && (
        <motion.div
          key={result.id}
          className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-bg/80 px-4 backdrop-blur-[3px]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          role="dialog"
          aria-modal="false"
          aria-label="Capsule result"
        >
          {!revealed && (
            <button onClick={onSkip} className="btn btn-ghost btn-sm absolute right-3 top-3 text-fg-2">
              Skip
            </button>
          )}
          <div className="relative flex flex-col items-center">
            <div className="relative">
              <CapsuleHalves rarity={result.rarity} open={revealed || phase === "opening"} />
              <motion.div
                className="absolute left-1/2 top-[86px] -translate-x-1/2"
                initial={{ opacity: 0, scale: 0.6, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ delay: revealed ? 0 : 0.35, duration: 0.45, ease: [0.2, 0.8, 0.2, 1] }}
              >
                <TokenAvatar src={market?.imageUrl} symbol={result.symbol} size={56} className="ring-1 ring-line-2" />
              </motion.div>
            </div>

            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: revealed ? 1 : 0, y: revealed ? 0 : 8 }}
              transition={{ duration: 0.35 }}
              className={cn("mt-2 w-[min(400px,calc(100vw-48px))] text-center", !revealed && "pointer-events-none")}
              aria-live="polite"
            >
              <div className="flex items-center justify-center gap-2">
                <span className="tag" style={{ color: meta.tone, borderColor: "currentColor" }}>
                  {meta.label}
                </span>
                {onchain ? <span className="tag border-up/40 text-up">Settled onchain</span> : <span className="tag border-gold/40 text-gold">Demo result</span>}
              </div>
              <h3 className="t-title mt-3">
                {formatInt(result.quantity)} <span className="serif-italic">{result.symbol}</span>
              </h3>
              <p className="t-label mt-1">{result.name}</p>
              <dl className="mt-5 grid grid-cols-2 border border-line text-left" style={{ borderRadius: 2 }}>
                <div className="border-r border-line p-3">
                  <dt className="panel-title">Est. market value</dt>
                  <dd className="num mt-1 text-[14px]">{est != null ? `≈ ${formatUsd(est)}` : "Unavailable"}</dd>
                  {est != null && hypeUsd ? <dd className="t-caption num">≈ {(est / hypeUsd).toFixed(4)} HYPE</dd> : null}
                </div>
                <div className="p-3">
                  <dt className="panel-title">Settlement</dt>
                  {onchain ? (
                    <>
                      <dd className="mt-1 text-[13px] text-fg-1">{claim?.state === "done" ? "Claimed to your wallet" : "Credited · ready to claim"}</dd>
                      <dd className="t-caption num">{result.id.replace("pull-", "pull #")}</dd>
                    </>
                  ) : (
                    <>
                      <dd className="mt-1 text-[13px] text-fg-1">Demo · nothing transferred</dd>
                      <dd className="t-caption flex items-center gap-1 text-up">
                        <ShieldCheck size={12} aria-hidden /> Commitment verified
                      </dd>
                    </>
                  )}
                </div>
              </dl>
              <p className="t-caption mt-3">
                {onchain
                  ? "Estimates use live Montra prices and are not a guarantee of value. Your reward stays claimable in the contract until you claim it."
                  : "Estimates use live Montra prices and are not a guarantee of value. Demo rewards cannot be claimed."}
              </p>
              {claim?.state === "error" && <p role="alert" className="mt-2 text-[12.5px] text-crimson">{claim.error}</p>}
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                {onchain && onClaim && claim?.state !== "done" && (
                  <button onClick={onClaim} className="btn btn-crimson btn-sm" disabled={claim?.state === "signing" || claim?.state === "pending"}>
                    {claim?.state === "signing" ? "Check wallet…" : claim?.state === "pending" ? "Claiming…" : `Claim ${result.symbol}`}
                  </button>
                )}
                {claim?.state === "done" && (
                  <span className="inline-flex items-center gap-1 text-[13px] text-up">
                    <Check size={14} aria-hidden /> Claimed
                  </span>
                )}
                <button onClick={onClose} className="btn btn-primary btn-sm">
                  <RotateCcw size={14} aria-hidden /> Return to machine
                </button>
                {onchain ? (
                  settleUrl && (
                    <a href={settleUrl} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">
                      View transaction <ArrowUpRight size={13} aria-hidden />
                    </a>
                  )
                ) : (
                  <Link href={`/fairness?pull=${result.id}`} className="btn btn-secondary btn-sm">
                    Verify pull
                  </Link>
                )}
                <a href={EXTERNAL.montraToken(result.token)} target="_blank" rel="noreferrer" className={cn("btn btn-ghost btn-sm")}>
                  Token market <ArrowUpRight size={13} aria-hidden />
                </a>
              </div>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
