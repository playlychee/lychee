import { cn } from "@/lib/utils";

/**
 * Engraving-style botanical line art (original). Monochrome strokes so they sit
 * quietly on the dark ground — used sparingly as section ornaments.
 */

type P = { className?: string; color?: string; opacity?: number };

function Leaf({ x, y, len, angle, w = 0.28, color }: { x: number; y: number; len: number; angle: number; w?: number; color: string }) {
  const hw = len * w;
  const veins = Array.from({ length: 6 }, (_, i) => {
    const t = (i + 1) / 7;
    const vx = len * t;
    const vy = hw * Math.sin(Math.PI * t) * 0.85;
    return `M${vx.toFixed(1)} 0 Q ${(vx + len * 0.06).toFixed(1)} ${(-vy * 0.5).toFixed(1)} ${(vx + len * 0.1).toFixed(1)} ${(-vy).toFixed(1)} M${vx.toFixed(1)} 0 Q ${(vx + len * 0.06).toFixed(1)} ${(vy * 0.5).toFixed(1)} ${(vx + len * 0.1).toFixed(1)} ${vy.toFixed(1)}`;
  }).join(" ");
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`} stroke={color} fill="none" strokeLinecap="round">
      <path d={`M0 0 C ${len * 0.3} ${-hw * 1.2} ${len * 0.75} ${-hw * 0.9} ${len} 0 C ${len * 0.75} ${hw * 0.9} ${len * 0.3} ${hw * 1.2} 0 0 Z`} strokeWidth={0.9} />
      <path d={`M0 0 L ${len * 0.97} 0`} strokeWidth={0.7} />
      <path d={veins} strokeWidth={0.45} opacity={0.8} />
      {/* shading hatch on the lower half */}
      <path
        d={Array.from({ length: 9 }, (_, i) => {
          const t = 0.12 + i * 0.09;
          const vx = len * t;
          const vy = hw * Math.sin(Math.PI * t) * 0.8;
          return `M${vx.toFixed(1)} ${(vy * 0.25).toFixed(1)} L ${(vx + 3).toFixed(1)} ${vy.toFixed(1)}`;
        }).join(" ")}
        strokeWidth={0.35}
        opacity={0.6}
      />
    </g>
  );
}

function Fruit({ x, y, r, color }: { x: number; y: number; r: number; color: string }) {
  // tubercles: rows of small arcs inside the circle
  const arcs: string[] = [];
  for (let row = -4; row <= 4; row++) {
    const yy = (row / 4.6) * r;
    const half = Math.sqrt(Math.max(0, r * r - yy * yy)) - 3;
    for (let xx = -half + (row % 2 ? 3 : 0); xx <= half; xx += 6.2) {
      arcs.push(`M${(xx - 2.4).toFixed(1)} ${yy.toFixed(1)} Q ${xx.toFixed(1)} ${(yy + 3.2).toFixed(1)} ${(xx + 2.4).toFixed(1)} ${yy.toFixed(1)}`);
    }
  }
  const hatch = Array.from({ length: 10 }, (_, i) => {
    const a = Math.PI * (0.15 + i * 0.07);
    return `M${(Math.cos(a) * r * 0.82).toFixed(1)} ${(Math.sin(a) * r * 0.82).toFixed(1)} L ${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`;
  }).join(" ");
  return (
    <g transform={`translate(${x} ${y})`} stroke={color} fill="none" strokeLinecap="round">
      <path d={`M0 ${-r * 0.92} C ${r * 0.25} ${-r * 1.06} ${r * 0.95} ${-r * 0.8} ${r} ${0} C ${r} ${r * 0.62} ${r * 0.55} ${r} 0 ${r} C ${-r * 0.55} ${r} ${-r} ${r * 0.62} ${-r} 0 C ${-r * 0.95} ${-r * 0.8} ${-r * 0.25} ${-r * 1.06} 0 ${-r * 0.92} Z`} strokeWidth={0.9} />
      <path d={arcs.join(" ")} strokeWidth={0.45} opacity={0.75} />
      <path d={hatch} strokeWidth={0.4} opacity={0.6} />
    </g>
  );
}

export function LycheeBranch({ className, color = "#b6a078", opacity = 0.5 }: P) {
  return (
    <svg viewBox="0 0 420 320" className={cn("h-auto w-full", className)} aria-hidden style={{ opacity }}>
      <g stroke={color} fill="none" strokeLinecap="round">
        <path d="M10 40 C 80 60 150 70 210 120 C 240 145 255 170 262 200" strokeWidth={1.4} />
        <path d="M210 120 C 230 118 260 128 290 150" strokeWidth={1} />
        <path d="M262 200 L 250 230 M262 200 L 278 228 M262 200 L 266 236 M290 150 L 318 176 M290 150 L 300 186" strokeWidth={0.8} />
        <path d="M14 44 C 70 64 140 74 200 118" strokeWidth={0.4} opacity={0.6} />
      </g>
      <Leaf x={60} y={52} len={110} angle={-28} color={color} />
      <Leaf x={110} y={62} len={96} angle={22} color={color} />
      <Leaf x={168} y={88} len={104} angle={-48} color={color} />
      <Leaf x={196} y={110} len={88} angle={38} w={0.24} color={color} />
      <Leaf x={232} y={124} len={92} angle={-12} color={color} />
      <Fruit x={246} y={248} r={22} color={color} />
      <Fruit x={284} y={246} r={20} color={color} />
      <Fruit x={268} y={282} r={21} color={color} />
      <Fruit x={322} y={198} r={19} color={color} />
      <Fruit x={304} y={208} r={17} color={color} />
    </svg>
  );
}

export function OpenLychee({ className, color = "#b6a078", opacity = 0.6 }: P) {
  return (
    <svg viewBox="0 0 200 200" className={cn("h-auto w-full", className)} aria-hidden style={{ opacity }}>
      <g stroke={color} fill="none" strokeLinecap="round">
        {/* peeled skin petals */}
        <path d="M100 150 C 60 160 34 140 32 112 C 50 120 70 126 86 134" strokeWidth={0.9} />
        <path d="M100 150 C 140 160 166 140 168 112 C 150 120 130 126 114 134" strokeWidth={0.9} />
        <path d="M44 120 Q 46 128 52 128 M58 126 Q 60 134 66 133 M140 133 Q 146 132 148 126 M154 128 Q 160 126 160 120" strokeWidth={0.5} />
        {/* translucent flesh */}
        <ellipse cx="100" cy="98" rx="38" ry="44" strokeWidth={1} />
        <path d="M78 70 C 70 86 70 110 80 126 M122 70 C 130 86 130 110 120 126" strokeWidth={0.5} opacity={0.7} />
        <path d="M86 62 Q 92 58 98 57" strokeWidth={0.6} />
        {/* seed silhouette inside */}
        <ellipse cx="100" cy="102" rx="13" ry="18" strokeWidth={0.7} strokeDasharray="2 2.4" />
        <path d="M70 92 L 74 96 M68 102 L 73 104 M70 112 L 75 113 M74 120 L 78 120" strokeWidth={0.4} />
      </g>
    </svg>
  );
}

export function LycheeSeed({ className, color = "#b6a078", opacity = 0.6 }: P) {
  return (
    <svg viewBox="0 0 120 160" className={cn("h-auto w-full", className)} aria-hidden style={{ opacity }}>
      <g stroke={color} fill="none" strokeLinecap="round">
        <path d="M60 20 C 86 22 96 60 92 96 C 88 128 74 142 60 142 C 46 142 32 128 28 96 C 24 60 34 22 60 20 Z" strokeWidth={1} />
        <path d="M60 20 C 52 40 50 70 56 140" strokeWidth={0.5} />
        {Array.from({ length: 14 }, (_, i) => (
          <path key={i} d={`M${66 + (i % 3)} ${36 + i * 7} Q ${78} ${38 + i * 7} ${88 - Math.abs(i - 7) * 1.2} ${40 + i * 7}`} strokeWidth={0.4} opacity={0.7} />
        ))}
        <ellipse cx="60" cy="26" rx="8" ry="4" strokeWidth={0.6} />
      </g>
    </svg>
  );
}

/** Small line-art vignettes for the "How it works" steps. */
export function StepArt({ step, className }: { step: 1 | 2 | 3; className?: string }) {
  const c = "#a2a59e";
  return (
    <svg viewBox="0 0 160 110" className={cn("h-auto w-full", className)} aria-hidden>
      <g stroke={c} fill="none" strokeLinecap="round" opacity={0.75}>
        <path d="M8 98 H152" strokeWidth={0.6} />
        {step === 1 && (
          <>
            {/* a garden gate — connecting */}
            <path d="M48 98 V44 A32 32 0 0 1 112 44 V98" strokeWidth={0.9} />
            <path d="M54 98 V46 A26 26 0 0 1 106 46 V98" strokeWidth={0.5} />
            {[60, 68, 76, 84, 92, 100].map((x) => (
              <path key={x} d={`M${x} 98 V${50 - Math.abs(80 - x) * 0.3}`} strokeWidth={0.5} />
            ))}
            <path d="M54 70 H106" strokeWidth={0.5} />
            <circle cx="80" cy="30" r="3" strokeWidth={0.6} />
            <path d="M30 98 C 26 80 34 70 30 58 M130 98 C 134 82 126 72 132 60" strokeWidth={0.5} />
          </>
        )}
        {step === 2 && (
          <>
            {/* the machine dial and a capsule */}
            <circle cx="80" cy="54" r="30" strokeWidth={0.9} />
            <circle cx="80" cy="54" r="24" strokeWidth={0.4} />
            {Array.from({ length: 24 }, (_, i) => {
              const a = (i / 24) * Math.PI * 2;
              return <path key={i} d={`M${80 + Math.cos(a) * 26} ${54 + Math.sin(a) * 26} L${80 + Math.cos(a) * 29} ${54 + Math.sin(a) * 29}`} strokeWidth={0.4} />;
            })}
            <path d="M80 54 L80 32" strokeWidth={1.2} />
            <circle cx="80" cy="32" r="4" strokeWidth={0.8} />
            <circle cx="80" cy="54" r="5" strokeWidth={0.8} />
            <path d="M68 98 V90 A12 9 0 0 1 92 90 V98" strokeWidth={0.7} />
          </>
        )}
        {step === 3 && (
          <>
            {/* an opened capsule revealing a token */}
            <path d="M54 72 A26 26 0 0 1 106 72 Z" strokeWidth={0.9} transform="rotate(-16 54 72) translate(0 -10)" />
            <path d="M54 76 A26 26 0 0 0 106 76 Z" strokeWidth={0.9} />
            <circle cx="80" cy="62" r="9" strokeWidth={0.8} />
            <circle cx="80" cy="62" r="5" strokeWidth={0.4} />
            {[[-1, -1], [1, -1], [0, -1.4], [-1.3, 0], [1.3, 0]].map(([dx, dy], i) => (
              <path key={i} d={`M${80 + dx * 16} ${62 + dy * 16} L${80 + dx * 22} ${62 + dy * 22}`} strokeWidth={0.5} />
            ))}
          </>
        )}
      </g>
    </svg>
  );
}
