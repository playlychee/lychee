import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function shortAddress(addr?: string | null, head = 6, tail = 4) {
  if (!addr) return "";
  if (addr.length <= head + tail + 2) return addr;
  return `${addr.slice(0, head)}…${addr.slice(-tail)}`;
}

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 });
const grouped = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

export function formatCompact(n: number | null | undefined) {
  if (n == null || !Number.isFinite(n)) return "—";
  return compact.format(n);
}

export function formatNumber(n: number | null | undefined, digits = 2) {
  if (n == null || !Number.isFinite(n)) return "—";
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: digits }).format(n);
}

export function formatInt(n: number | null | undefined) {
  if (n == null || !Number.isFinite(n)) return "—";
  return grouped.format(Math.round(n));
}

/** Token amounts: whole numbers grouped; fractions (e.g. a slice of a tokenised share) to 2 significant digits. */
export function formatQty(n: number | null | undefined) {
  if (n == null || !Number.isFinite(n)) return "—";
  if (Math.abs(n) >= 1 || n === 0) return grouped.format(Math.round(n));
  return String(Number(n.toPrecision(2)));
}

/** USD with sensible precision for very small token prices. */
export function formatUsd(n: number | null | undefined, opts: { compact?: boolean } = {}) {
  if (n == null || !Number.isFinite(n)) return "—";
  if (opts.compact && Math.abs(n) >= 10_000) return `$${compact.format(n)}`;
  if (n === 0) return "$0.00";
  const abs = Math.abs(n);
  if (abs >= 1) return `$${grouped.format(Number(n.toFixed(2)))}`;
  if (abs >= 0.01) return `$${n.toFixed(4)}`;
  // show 3 significant digits after leading zeros: $0.0₄5619
  const exp = Math.floor(Math.log10(abs));
  const zeros = -exp - 1;
  const sig = Math.round(abs / 10 ** (exp - 2));
  if (zeros >= 4) return `$0.0${subscript(zeros)}${sig}`;
  return `$${n.toFixed(zeros + 3)}`;
}

function subscript(n: number) {
  return String(n)
    .split("")
    .map((d) => "₀₁₂₃₄₅₆₇₈₉"[Number(d)])
    .join("");
}

export function formatPct(n: number | null | undefined, digits = 2) {
  if (n == null || !Number.isFinite(n)) return "—";
  const s = n > 0 ? "+" : "";
  return `${s}${n.toFixed(digits)}%`;
}

export function bpsToPct(bps: number, digits = 2) {
  return `${(bps / 100).toFixed(digits)}%`;
}

export function timeAgo(ms: number, now = Date.now()) {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

export function trendOf(n: number | null | undefined): "up" | "down" | "flat" {
  if (n == null || !Number.isFinite(n) || Math.abs(n) < 0.005) return "flat";
  return n > 0 ? "up" : "down";
}
