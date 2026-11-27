import { useId } from "react";
import type { Rarity } from "@/config/machine";
import { cn } from "@/lib/utils";

/**
 * A Lychee capsule: a crimson sphere with an engraved tubercle skin, split by a
 * seam. Rarity is carried by the seam band only — restrained, never gaudy:
 *   common    → patinated bronze seam
 *   rare      → ivory band
 *   legendary → antique-gold band with a faint gold halo
 */
export const CAPSULE_BAND: Record<Rarity, { band: string; edge: string; glow: string | null }> = {
  common: { band: "#6f5f48", edge: "#3e342a", glow: null },
  rare: { band: "#e9e4d3", edge: "#9d978a", glow: null },
  legendary: { band: "#c9ae74", edge: "#7d6738", glow: "#b6a078" },
};

export function CapsuleDefs({ prefix }: { prefix: string }) {
  return (
    <defs>
      <radialGradient id={`${prefix}-skin`} cx="0.34" cy="0.3" r="0.85">
        <stop offset="0" stopColor="#c8636b" />
        <stop offset="0.3" stopColor="#a8394a" />
        <stop offset="0.7" stopColor="#74202c" />
        <stop offset="1" stopColor="#350c12" />
      </radialGradient>
      <pattern id={`${prefix}-tub`} width="6" height="5.2" patternUnits="userSpaceOnUse">
        <path d="M0.6 1.2Q2 3 3.4 1.2" stroke="#3e0d14" strokeOpacity="0.6" strokeWidth="0.6" fill="none" strokeLinecap="round" />
        <path d="M3.6 3.8Q5 5.6 6.4 3.8" stroke="#3e0d14" strokeOpacity="0.6" strokeWidth="0.6" fill="none" strokeLinecap="round" />
        <path d="M-2.4 3.8Q-1 5.6 0.4 3.8" stroke="#3e0d14" strokeOpacity="0.6" strokeWidth="0.6" fill="none" strokeLinecap="round" />
      </pattern>
      <radialGradient id={`${prefix}-shade`} cx="0.5" cy="0.5" r="0.5">
        <stop offset="0.6" stopColor="#000" stopOpacity="0" />
        <stop offset="1" stopColor="#000" stopOpacity="0.45" />
      </radialGradient>
    </defs>
  );
}

/** Draws a capsule centred at (cx, cy) with radius r. Requires <CapsuleDefs prefix>. */
export function CapsuleShape({ prefix, cx, cy, r, rarity, tilt = 0 }: { prefix: string; cx: number; cy: number; r: number; rarity: Rarity; tilt?: number }) {
  const b = CAPSULE_BAND[rarity];
  const bandH = rarity === "common" ? r * 0.1 : r * 0.2;
  return (
    <g transform={`translate(${cx} ${cy}) rotate(${tilt})`}>
      {b.glow && <circle r={r * 1.35} fill={b.glow} opacity={0.12} />}
      <circle r={r} fill={`url(#${prefix}-skin)`} />
      <circle r={r} fill={`url(#${prefix}-tub)`} />
      <circle r={r} fill={`url(#${prefix}-shade)`} />
      <clipPath id={`${prefix}-c-${cx.toFixed(0)}-${cy.toFixed(0)}`}>
        <circle r={r} />
      </clipPath>
      <g clipPath={`url(#${prefix}-c-${cx.toFixed(0)}-${cy.toFixed(0)})`}>
        <rect x={-r} y={-bandH / 2} width={r * 2} height={bandH} fill={b.band} />
        <rect x={-r} y={-bandH / 2} width={r * 2} height={bandH} fill={`url(#${prefix}-shade)`} />
        <line x1={-r} x2={r} y1={-bandH / 2} y2={-bandH / 2} stroke={b.edge} strokeWidth={0.6} />
        <line x1={-r} x2={r} y1={bandH / 2} y2={bandH / 2} stroke={b.edge} strokeWidth={0.6} />
      </g>
      <ellipse cx={-r * 0.36} cy={-r * 0.42} rx={r * 0.32} ry={r * 0.2} transform={`rotate(-30 ${-r * 0.36} ${-r * 0.42})`} fill="#f6e9e2" opacity={0.2} />
      <circle cx={-r * 0.48} cy={-r * 0.5} r={r * 0.07} fill="#fff" opacity={0.55} />
    </g>
  );
}

/** Standalone capsule illustration, e.g. for legends and reveal cards. */
export function Capsule({ rarity, size = 48, className, title }: { rarity: Rarity; size?: number; className?: string; title?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg width={size} height={size} viewBox="-24 -24 48 48" className={cn("shrink-0 overflow-visible", className)} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <CapsuleDefs prefix={id} />
      <CapsuleShape prefix={id} cx={0} cy={0} r={18} rarity={rarity} />
    </svg>
  );
}
