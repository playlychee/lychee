"use client";

import { motion, useReducedMotion } from "motion/react";
import { useId, useMemo } from "react";
import type { Rarity } from "@/config/machine";
import { cn } from "@/lib/utils";
import { CapsuleDefs, CapsuleShape } from "./capsule";

export type MachinePhase = "idle" | "waiting" | "mixing" | "dispensing" | "dispensed" | "closed";

/**
 * The Lychee Machine — an antique capsule instrument in aged brass, blackened
 * metal and old glass. Pure SVG + Motion. The machine only ever *displays* a
 * result it is given; it never decides one.
 */

const CX = 210;
const CY = 208;
const R = 150;
const CAP_R = 15;

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function packCapsules() {
  const rnd = seeded(42);
  const out: { x: number; y: number; rarity: Rarity; tilt: number }[] = [];
  const rows = 6;
  for (let row = 0; row < rows; row++) {
    const y = CY + R - CAP_R - 10 - row * (CAP_R * 1.72);
    const dy = y - CY;
    const half = Math.sqrt(Math.max(0, (R - CAP_R - 6) ** 2 - dy * dy));
    const n = Math.floor((half * 2) / (CAP_R * 2.02));
    const start = CX - ((n - 1) * CAP_R * 2.02) / 2 + (row % 2 ? CAP_R * 0.5 : 0) * (rnd() > 0.5 ? 1 : -1) * 0.4;
    for (let i = 0; i < n; i++) {
      if (row === rows - 1 && rnd() < 0.45) continue; // ragged top of the pile
      const r = rnd();
      out.push({
        x: start + i * CAP_R * 2.02 + (rnd() - 0.5) * 3,
        y: y + (rnd() - 0.5) * 4,
        rarity: r < 0.07 ? "legendary" : r < 0.3 ? "rare" : "common",
        tilt: (rnd() - 0.5) * 50,
      });
    }
  }
  return out;
}

export function LycheeMachine({
  phase = "idle",
  result,
  className,
  label = "GENESIS",
  number = "No. 01",
  onCrank,
  crankDisabled,
}: {
  phase?: MachinePhase;
  result?: Rarity | null;
  className?: string;
  label?: string;
  number?: string;
  onCrank?: () => void;
  crankDisabled?: boolean;
}) {
  const id = useId().replace(/:/g, "");
  const reduce = useReducedMotion();
  const capsules = useMemo(() => packCapsules(), []);
  const mixing = phase === "mixing";
  const waiting = phase === "waiting";
  const dispensing = phase === "dispensing" || phase === "dispensed";

  const lampColor =
    phase === "closed" ? "#5a2a2f" : phase === "dispensed" && result === "legendary" ? "#d8bf86" : phase === "dispensed" && result === "rare" ? "#f0efe7" : waiting || mixing ? "#e0a25e" : "#b6a078";

  return (
    <svg viewBox="0 0 420 600" className={cn("h-auto w-full select-none", className)} role="img" aria-label={`The Lychee capsule machine, ${phase}`}>
      <CapsuleDefs prefix={id} />
      <defs>
        <linearGradient id={`${id}-brass`} x1="0" x2="1">
          <stop offset="0" stopColor="#3e3220" />
          <stop offset="0.18" stopColor="#8a7347" />
          <stop offset="0.42" stopColor="#d2bb86" />
          <stop offset="0.55" stopColor="#a68c5a" />
          <stop offset="0.8" stopColor="#6b5733" />
          <stop offset="1" stopColor="#2e2516" />
        </linearGradient>
        <linearGradient id={`${id}-brassV`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#d9c38f" />
          <stop offset="0.45" stopColor="#9c8352" />
          <stop offset="1" stopColor="#4a3b22" />
        </linearGradient>
        <linearGradient id={`${id}-body`} x1="0" x2="1">
          <stop offset="0" stopColor="#060706" />
          <stop offset="0.25" stopColor="#151816" />
          <stop offset="0.5" stopColor="#1e221f" />
          <stop offset="0.75" stopColor="#121512" />
          <stop offset="1" stopColor="#050605" />
        </linearGradient>
        <radialGradient id={`${id}-glass`} cx="0.42" cy="0.36" r="0.7">
          <stop offset="0" stopColor="#d9e0d6" stopOpacity="0.06" />
          <stop offset="0.7" stopColor="#9aa89c" stopOpacity="0.07" />
          <stop offset="0.93" stopColor="#c8d2c6" stopOpacity="0.16" />
          <stop offset="1" stopColor="#eef2ea" stopOpacity="0.32" />
        </radialGradient>
        <radialGradient id={`${id}-interior`} cx="0.5" cy="0.45" r="0.6">
          <stop offset="0" stopColor="#1b231f" stopOpacity="0.55" />
          <stop offset="1" stopColor="#050706" stopOpacity="0.85" />
        </radialGradient>
        <radialGradient id={`${id}-lamp`} cx="0.4" cy="0.35" r="0.7">
          <stop offset="0" stopColor="#fff" stopOpacity="0.9" />
          <stop offset="0.35" stopColor={lampColor} />
          <stop offset="1" stopColor="#1a120a" />
        </radialGradient>
        <radialGradient id={`${id}-floor`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#000" stopOpacity="0.7" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
        <clipPath id={`${id}-globe`}>
          <circle cx={CX} cy={CY} r={R - 3} />
        </clipPath>
        <pattern id={`${id}-engrave`} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="8" stroke="#b6a078" strokeOpacity="0.06" strokeWidth="1" />
        </pattern>
      </defs>

      {/* floor shadow */}
      <ellipse cx={CX} cy={578} rx={190} ry={18} fill={`url(#${id}-floor)`} />

      {/* ---------------- globe ---------------- */}
      <circle cx={CX} cy={CY} r={R} fill={`url(#${id}-interior)`} />
      <g clipPath={`url(#${id}-globe)`}>
        {/* faint reflection of a window in the back glass */}
        <path d={`M${CX + 40} ${CY - 120} q 50 20 70 80 l -14 4 q -22 -54 -64 -72 z`} fill="#f0efe7" opacity={0.05} />
        <motion.g
          animate={
            mixing && !reduce
              ? { rotate: [0, -4, 5, -3, 2, 0], y: [0, -10, 4, -6, 2, 0] }
              : waiting && !reduce
                ? { y: [0, -1.5, 0] }
                : { rotate: 0, y: 0 }
          }
          transition={mixing ? { duration: 1.1, ease: "easeInOut" } : waiting ? { duration: 1.6, repeat: Infinity, ease: "easeInOut" } : { duration: 0.3 }}
          style={{ transformOrigin: `${CX}px ${CY + 90}px` }}
        >
          {capsules.map((c, i) => (
            <motion.g
              key={i}
              animate={
                mixing && !reduce
                  ? { x: [0, (i % 5) - 2, -((i * 7) % 9) + 4, 0], y: [0, -14 - (i % 4) * 6, 3, 0] }
                  : { x: 0, y: 0 }
              }
              transition={{ duration: 1.05, delay: (i % 6) * 0.02, ease: "easeInOut" }}
            >
              <CapsuleShape prefix={id} cx={c.x} cy={c.y} r={CAP_R} rarity={c.rarity} tilt={c.tilt} />
            </motion.g>
          ))}
        </motion.g>
        {/* agitator spindle */}
        <rect x={CX - 3} y={CY + R - 34} width={6} height={30} fill={`url(#${id}-brass)`} opacity={0.6} />
      </g>
      {/* glass body + highlights */}
      <circle cx={CX} cy={CY} r={R} fill={`url(#${id}-glass)`} />
      <circle cx={CX} cy={CY} r={R} fill="none" stroke="#e6e9e1" strokeOpacity={0.22} strokeWidth={1.2} />
      <path d={`M${CX - 118} ${CY - 40} A ${R - 22} ${R - 22} 0 0 1 ${CX - 30} ${CY - 124}`} stroke="#fff" strokeOpacity={0.34} strokeWidth={9} strokeLinecap="round" fill="none" />
      <path d={`M${CX - 126} ${CY + 2} A ${R - 18} ${R - 18} 0 0 1 ${CX - 122} ${CY - 22}`} stroke="#fff" strokeOpacity={0.22} strokeWidth={5} strokeLinecap="round" fill="none" />
      <path d={`M${CX + 108} ${CY + 70} A ${R - 20} ${R - 20} 0 0 1 ${CX + 60} ${CY + 112}`} stroke="#fff" strokeOpacity={0.1} strokeWidth={6} strokeLinecap="round" fill="none" />
      <circle cx={CX - 62} cy={CY - 96} r={4} fill="#fff" opacity={0.6} />

      {/* ---------------- cap + finial ---------------- */}
      <path d={`M${CX - 70} 76 Q ${CX} 30 ${CX + 70} 76 Z`} fill={`url(#${id}-brass)`} />
      <path d={`M${CX - 70} 76 Q ${CX} 30 ${CX + 70} 76`} fill="none" stroke="#e8d5a4" strokeOpacity={0.5} strokeWidth={0.8} />
      <rect x={CX - 78} y={72} width={156} height={12} rx={1} fill={`url(#${id}-brass)`} />
      <rect x={CX - 78} y={72} width={156} height={12} rx={1} fill={`url(#${id}-engrave)`} />
      {Array.from({ length: 9 }, (_, i) => (
        <circle key={i} cx={CX - 66 + i * 16.5} cy={78} r={1.4} fill="#3a2f1c" />
      ))}
      <rect x={CX - 6} y={30} width={12} height={20} fill={`url(#${id}-brass)`} />
      <circle cx={CX} cy={26} r={9} fill={`url(#${id}-brass)`} />
      <path d={`M${CX + 4} 20 C ${CX + 10} 8 ${CX + 22} 4 ${CX + 32} 8 C ${CX + 24} 16 ${CX + 14} 20 ${CX + 4} 20 Z`} fill="#4f7060" stroke="#26392f" strokeWidth={0.6} />
      <path d={`M${CX + 6} 19 C ${CX + 14} 14 ${CX + 22} 11 ${CX + 30} 9`} stroke="#26392f" strokeWidth={0.6} fill="none" />

      {/* ---------------- collar ---------------- */}
      <ellipse cx={CX} cy={CY + R - 6} rx={112} ry={14} fill="#0a0c0b" />
      <path d={`M${CX - 118} ${CY + R - 4} h 236 v 22 h -236 z`} fill={`url(#${id}-brass)`} />
      <path d={`M${CX - 118} ${CY + R - 4} h 236`} stroke="#ead7a6" strokeOpacity={0.55} strokeWidth={0.8} />
      {Array.from({ length: 11 }, (_, i) => (
        <circle key={i} cx={CX - 105 + i * 21} cy={CY + R + 7} r={1.6} fill="#3a2f1c" />
      ))}

      {/* ---------------- cabinet ---------------- */}
      <path d={`M${CX - 122} ${CY + R + 18} L ${CX + 122} ${CY + R + 18} L ${CX + 138} 548 L ${CX - 138} 548 Z`} fill={`url(#${id}-body)`} />
      <path d={`M${CX - 122} ${CY + R + 18} L ${CX + 122} ${CY + R + 18} L ${CX + 138} 548 L ${CX - 138} 548 Z`} fill={`url(#${id}-engrave)`} />
      <path d={`M${CX - 122} ${CY + R + 18} L ${CX - 138} 548`} stroke={`url(#${id}-brassV)`} strokeWidth={3} />
      <path d={`M${CX + 122} ${CY + R + 18} L ${CX + 138} 548`} stroke={`url(#${id}-brassV)`} strokeWidth={3} />

      {/* botanical engraving on the cabinet flanks */}
      {[-1, 1].map((s) => (
        <g key={s} stroke="#b6a078" strokeOpacity={0.32} strokeWidth={0.8} fill="none" strokeLinecap="round">
          <path d={`M${CX + s * 108} 400 C ${CX + s * 100} 430 ${CX + s * 112} 460 ${CX + s * 104} 500 C ${CX + s * 100} 515 ${CX + s * 106} 528 ${CX + s * 112} 536`} />
          {[412, 438, 464, 490].map((y, k) => (
            <path key={y} d={`M${CX + s * 106} ${y} c ${s * -8} -4 ${s * -14} -2 ${s * -18} ${k % 2 ? 6 : 4} c ${s * 6} 2 ${s * 12} 0 ${s * 18} -${k % 2 ? 6 : 4}`} />
          ))}
          <circle cx={CX + s * 100} cy={452} r={4} />
          <circle cx={CX + s * 100} cy={452} r={1.2} fill="#b6a078" fillOpacity={0.4} />
        </g>
      ))}

      {/* front panel */}
      <rect x={CX - 84} y={384} width={168} height={146} fill="none" stroke="#b6a078" strokeOpacity={0.4} strokeWidth={0.8} />
      <rect x={CX - 80} y={388} width={160} height={138} fill="none" stroke="#b6a078" strokeOpacity={0.15} strokeWidth={0.6} />

      {/* name plaque */}
      <rect x={CX - 46} y={394} width={92} height={22} rx={1} fill={`url(#${id}-brassV)`} />
      <rect x={CX - 43} y={397} width={86} height={16} rx={1} fill="none" stroke="#3a2f1c" strokeOpacity={0.6} strokeWidth={0.6} />
      <text x={CX} y={409.5} textAnchor="middle" fontFamily="var(--font-serif), Georgia, serif" fontSize={11} letterSpacing={2.2} fill="#2a2113">
        {label}
      </text>

      {/* status lamp */}
      <circle cx={CX + 64} cy={405} r={6.5} fill={`url(#${id}-brass)`} />
      <motion.circle
        cx={CX + 64}
        cy={405}
        r={4.2}
        fill={`url(#${id}-lamp)`}
        animate={waiting && !reduce ? { opacity: [1, 0.45, 1] } : { opacity: 1 }}
        transition={waiting ? { duration: 1.2, repeat: Infinity } : { duration: 0.2 }}
      />
      <text x={CX - 64} y={407.5} textAnchor="middle" fontFamily="var(--font-geist-mono), monospace" fontSize={6} letterSpacing={0.6} fill="#b6a078" fillOpacity={0.7}>
        {number}
      </text>

      {/* crank */}
      <g
        role={onCrank ? "button" : undefined}
        aria-label={onCrank ? "Turn the crank" : undefined}
        tabIndex={onCrank && !crankDisabled ? 0 : -1}
        onClick={() => !crankDisabled && onCrank?.()}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !crankDisabled) {
            e.preventDefault();
            onCrank?.();
          }
        }}
        style={{ cursor: onCrank && !crankDisabled ? "pointer" : "default", outline: "none" }}
        className="crank"
      >
        <circle cx={CX} cy={456} r={34} fill="#070807" stroke={`url(#${id}-brass)`} strokeWidth={3} />
        <circle cx={CX} cy={456} r={28} fill="none" stroke="#b6a078" strokeOpacity={0.25} strokeWidth={0.6} />
        {Array.from({ length: 24 }, (_, i) => {
          const a = (i / 24) * Math.PI * 2;
          return (
            <line
              key={i}
              x1={CX + Math.cos(a) * 29}
              y1={456 + Math.sin(a) * 29}
              x2={CX + Math.cos(a) * (i % 2 ? 31 : 32.5)}
              y2={456 + Math.sin(a) * (i % 2 ? 31 : 32.5)}
              stroke="#b6a078"
              strokeOpacity={0.5}
              strokeWidth={0.7}
            />
          );
        })}
        <motion.g
          animate={mixing && !reduce ? { rotate: 360 } : { rotate: 0 }}
          transition={mixing ? { duration: 1.05, ease: [0.45, 0, 0.2, 1] } : { duration: 0 }}
          style={{ transformOrigin: `${CX}px 456px` }}
        >
          <rect x={CX - 4} y={430} width={8} height={52} rx={3} fill={`url(#${id}-brassV)`} />
          <circle cx={CX} cy={432} r={7} fill={`url(#${id}-brass)`} />
          <circle cx={CX} cy={432} r={3.2} fill="#7c2a33" />
          <circle cx={CX} cy={456} r={11} fill={`url(#${id}-brass)`} />
          <circle cx={CX} cy={456} r={4} fill="#2a2113" />
        </motion.g>
      </g>

      {/* chute + tray */}
      <path d={`M${CX - 30} 528 v -24 a 30 22 0 0 1 60 0 v 24 z`} fill="#030403" stroke={`url(#${id}-brass)`} strokeWidth={2.5} />
      <motion.path
        d={`M${CX - 27} 506 a 27 19 0 0 1 54 0 v 4 h -54 z`}
        fill="#1b1f1c"
        stroke="#b6a078"
        strokeOpacity={0.35}
        strokeWidth={0.6}
        animate={dispensing ? { scaleY: 0.2, opacity: 0.6 } : { scaleY: 1, opacity: 1 }}
        transition={{ duration: 0.25 }}
        style={{ transformOrigin: `${CX}px 488px` }}
      />
      {dispensing && result && (
        <motion.g
          initial={reduce ? { opacity: 0 } : { y: -36, opacity: 0 }}
          animate={reduce ? { opacity: 1 } : { y: [-36, 0, -6, 0], opacity: [0, 1, 1, 1] }}
          transition={{ duration: 0.6, ease: "easeOut", times: [0, 0.6, 0.8, 1] }}
        >
          <CapsuleShape prefix={id} cx={CX} cy={514} r={13} rarity={result} />
        </motion.g>
      )}
      <path d={`M${CX - 44} 528 h 88 l -6 12 h -76 z`} fill={`url(#${id}-brass)`} />

      {/* plinth */}
      <rect x={CX - 150} y={546} width={300} height={14} fill={`url(#${id}-brass)`} />
      <rect x={CX - 150} y={546} width={300} height={14} fill={`url(#${id}-engrave)`} />
      <path d={`M${CX - 150} 546 h 300`} stroke="#ead7a6" strokeOpacity={0.5} strokeWidth={0.8} />
      <rect x={CX - 158} y={560} width={316} height={8} fill="#0c0d0c" stroke="#b6a078" strokeOpacity={0.3} strokeWidth={0.6} />
      {[-140, 140].map((dx) => (
        <path key={dx} d={`M${CX + dx - 12} 568 h 24 l -4 8 h -16 z`} fill={`url(#${id}-brass)`} />
      ))}

      {phase === "closed" && (
        <g>
          <rect x={CX - 60} y={CY - 14} width={120} height={28} fill="#080909" fillOpacity={0.85} stroke="#b84651" strokeOpacity={0.6} />
          <text x={CX} y={CY + 4} textAnchor="middle" fontFamily="var(--font-geist-mono), monospace" fontSize={10} letterSpacing={2} fill="#f0efe7">
            CLOSED
          </text>
        </g>
      )}
    </svg>
  );
}
