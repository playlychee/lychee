"use client";

import Link from "next/link";
import { ArrowUpRight, Info, Lock, RotateCcw } from "lucide-react";
import { formatEther } from "viem";
import { PAID_PULLS_ENABLED } from "@/config/machine";
import { explorerTx } from "@/config/network";
import { useNow } from "@/hooks/use-now";
import { usePendingPulls, type PendingPull, type usePaidMachine } from "@/hooks/use-paid-machine";
import { cn, formatNumber, formatUsd } from "@/lib/utils";

type Paid = ReturnType<typeof usePaidMachine>;

const fmt = (v: bigint, d = 5) => formatNumber(Number(formatEther(v)), d);

function duration(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(s / 60);
  return m ? `${m}m ${String(s % 60).padStart(2, "0")}s` : `${s}s`;
}

export function PaidControls({ p, hypeUsd, slot }: { p: Paid; hypeUsd: number | null; slot: string }) {
  const m = p.machine;
  const now = useNow();
  const pending = usePendingPulls(p.address, m);
  const priceUsd = m && hypeUsd ? Number(formatEther(m.price)) * hypeUsd : null;
  const statusId = `paid-status-${slot}`;

  if (!PAID_PULLS_ENABLED) {
    return (
      <div className="flex flex-col gap-2.5">
        <button className="btn btn-secondary btn-lg w-full" disabled>
          <Lock size={14} aria-hidden /> Paid pulls are disabled in this deployment
        </button>
        <p className="t-caption">Paid pulls stay off until independent randomness, an audit, a funded inventory and legal review are complete.</p>
      </div>
    );
  }

  const status = (() => {
    switch (p.phase) {
      case "review":
        return "Review the details, then confirm in your wallet.";
      case "signing":
        return "Confirm the transaction in your wallet.";
      case "submitted":
        return "Transaction sent. Waiting for it to be included…";
      case "settling":
        return p.activePull
          ? `Pull #${p.activePull.pullId} recorded. Waiting for the randomness reveal · ${duration(now - p.activePull.requestedAt)}`
          : "Waiting for settlement…";
      case "mixing":
      case "dispensing":
      case "opening":
        return "Settled onchain. Opening your capsule…";
      case "revealed":
        return "Revealed. Your reward is claimable from the contract.";
      case "refundable":
        return "This pull was not settled in time. You can reclaim the full price.";
      case "error":
        return p.error ?? "Something went wrong.";
      default:
        return p.blocker ?? (p.insufficient ? "Your HYPE balance doesn't cover the price plus network fee." : "Ready. Each paid pull is one transaction you confirm yourself.");
    }
  })();

  return (
    <div className="flex flex-col gap-2.5">
      {p.phase === "review" && m ? (
        <div className="card flex flex-col gap-3 border-line-2 p-4" role="group" aria-label="Review paid pull">
          <div className="panel-title">Review</div>
          <dl className="flex flex-col gap-1.5 text-[13px]">
            <div className="flex justify-between">
              <dt className="text-fg-1">Price (paid to the machine)</dt>
              <dd className="num">{fmt(m.price, 6)} HYPE</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-fg-1">Network fee (estimate)</dt>
              <dd className="num">{p.feeEstimate != null ? `≈ ${fmt(p.feeEstimate, 6)} HYPE` : "set by your wallet"}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-fg-1">USD equivalent (estimate)</dt>
              <dd className="num">{priceUsd != null ? `≈ ${formatUsd(priceUsd)}` : "unavailable"}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-fg-1">Your balance</dt>
              <dd className={cn("num", p.insufficient && "text-crimson")}>{p.balance ? `${formatNumber(Number(p.balance.formatted), 5)} HYPE` : "…"}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-fg-1">Odds</dt>
              <dd className="num">
                {m.legendaryBps / 100}% · {m.rareBps / 100}% · {m.commonBps / 100}%
              </dd>
            </div>
            {p.session.pulls > 0 && (
              <div className="flex justify-between border-t border-line pt-1.5">
                <dt className="text-fg-1">This session</dt>
                <dd className="num">
                  {p.session.pulls} pull{p.session.pulls === 1 ? "" : "s"} · {fmt(p.session.spent)} HYPE
                </dd>
              </div>
            )}
          </dl>
          <p className="t-caption">A reward can be worth less than what you pay, and token prices change. If a pull isn&rsquo;t settled within {Math.round(m.settlementTimeout / 60)} minutes you can reclaim the full price.</p>
          <label className="flex cursor-pointer items-start gap-2.5 text-[12.5px] text-fg-1">
            <input
              type="checkbox"
              className="mt-[3px] h-3.5 w-3.5 accent-[#b84651]"
              checked={p.attested}
              onChange={(e) => p.setAttested(e.target.checked)}
            />
            <span>
              I am 18 or older, paid participation is lawful where I live, and I accept the{" "}
              <Link href="/legal/terms" className="link" target="_blank">Terms</Link> and{" "}
              <Link href="/legal/responsible-play" className="link" target="_blank">Responsible Play</Link>.
            </span>
          </label>
          <div className="flex gap-2">
            <button className="btn btn-crimson flex-1" onClick={p.confirm} disabled={!p.attested || p.insufficient || !!p.blocker} aria-describedby={statusId}>
              Confirm in wallet
            </button>
            <button className="btn btn-secondary" onClick={p.cancel}>
              Cancel
            </button>
          </div>
        </div>
      ) : p.phase === "refundable" && p.activePull ? (
        <button className="btn btn-crimson btn-lg w-full" onClick={() => p.refund(p.activePull!.pullId)}>
          <RotateCcw size={15} aria-hidden /> Reclaim {fmt(p.activePull.paid)} HYPE
        </button>
      ) : (
        <button
          className="btn btn-crimson btn-lg w-full"
          onClick={p.phase === "error" || p.phase === "revealed" ? () => { p.reset(); p.review(); } : p.review}
          disabled={!!p.blocker || p.busy || p.insufficient}
          aria-describedby={statusId}
        >
          {p.busy ? (p.phase === "signing" ? "Check your wallet…" : "Pulling…") : m ? `Pull · ${fmt(m.price)} HYPE` : "Pull"}
        </button>
      )}

      {p.requestTx && (p.phase === "submitted" || p.phase === "settling") && explorerTx(p.requestTx) && (
        <a href={explorerTx(p.requestTx)!} target="_blank" rel="noreferrer" className="link inline-flex w-fit items-center gap-1 text-[12.5px]">
          View pull transaction <ArrowUpRight size={12} aria-hidden />
        </a>
      )}

      <div id={statusId} data-paid-status role="status" aria-live="polite" className={cn("border-l-2 px-3 py-1 text-[12.5px]", p.phase === "error" ? "border-crimson text-fg" : "border-line-2 text-fg-1")}>
        {status}
      </div>

      <p className="t-caption flex gap-1.5">
        <Info size={13} className="mt-[2px] shrink-0" aria-hidden />
        Lychee never sends a transaction without your click and never asks for token approvals.
      </p>

      <PendingList rows={(pending.data ?? []).filter((r) => r.pullId !== p.activePull?.pullId)} onResume={p.resume} onRefund={p.refund} disabled={p.busy} />
    </div>
  );
}

export function PendingList({ rows, onResume, onRefund, disabled }: { rows: PendingPull[]; onResume?: (r: PendingPull) => void; onRefund: (id: bigint) => void; disabled: boolean }) {
  const now = useNow();
  if (!rows.length) return null;
  return (
    <div className="card p-4">
      <div className="panel-title">Pending settlements</div>
      <ul className="mt-2 flex flex-col">
        {rows.map((r) => {
          const refundable = now > 0 && now >= r.refundableAt;
          return (
            <li key={String(r.pullId)} className="flex items-center justify-between gap-2 border-b border-line py-2 text-[12.5px] last:border-0">
              <span className="num">#{String(r.pullId)}</span>
              <span className="t-caption">{refundable ? "refund available" : `refund in ${duration(r.refundableAt - now)}`}</span>
              {refundable ? (
                <button className="link" onClick={() => onRefund(r.pullId)} disabled={disabled}>
                  Refund {fmt(r.paid)} HYPE
                </button>
              ) : onResume ? (
                <button className="link" onClick={() => onResume(r)} disabled={disabled}>
                  Watch
                </button>
              ) : (
                <span className="t-caption">awaiting reveal</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
