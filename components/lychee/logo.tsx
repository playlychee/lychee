import { useId } from "react";
import { BRAND, FRUIT, HIGHLIGHT, LEAF, LEAF_RIB, RING_TICKS, STEM, TUBERCLES, type EmblemVariant } from "@/lib/brand/emblem";
import { cn } from "@/lib/utils";

export function Emblem({
  size = 28,
  variant = "color",
  seal = false,
  className,
  title = "Lychee",
}: {
  size?: number;
  variant?: EmblemVariant;
  seal?: boolean;
  className?: string;
  title?: string | null;
}) {
  const id = useId().replace(/:/g, "");
  const mono = variant !== "color";
  const monoColor = variant === "ivory" ? BRAND.ivory : variant === "crimson" ? BRAND.crimson : BRAND.ink;

  const body = mono ? (
    <>
      <mask id={`${id}m`}>
        <rect x="-4" y="-4" width="40" height="40" fill="#fff" />
        {TUBERCLES.map((d) => (
          <path key={d} d={d} stroke="#000" strokeWidth={0.45} fill="none" strokeLinejoin="round" />
        ))}
      </mask>
      <path d={FRUIT} fill={monoColor} mask={`url(#${id}m)`} />
      <path d={STEM} stroke={monoColor} strokeWidth={1.1} fill="none" strokeLinecap="round" />
      <path d={LEAF} fill={monoColor} />
    </>
  ) : (
    <>
      <defs>
        <radialGradient id={`${id}g`} cx="0.36" cy="0.34" r="0.78">
          <stop offset="0" stopColor={BRAND.crimsonLight} />
          <stop offset="0.55" stopColor={BRAND.crimson} />
          <stop offset="1" stopColor={BRAND.crimsonDeep} />
        </radialGradient>
      </defs>
      <path d={FRUIT} fill={`url(#${id}g)`} />
      {TUBERCLES.map((d) => (
        <path key={d} d={d} stroke={BRAND.crimsonDeep} strokeOpacity={0.9} strokeWidth={0.55} fill="none" strokeLinejoin="round" />
      ))}
      <path d={HIGHLIGHT} fill={BRAND.ivory} fillOpacity={0.28} />
      <path d={STEM} stroke={BRAND.gold} strokeWidth={1.1} fill="none" strokeLinecap="round" />
      <path d={LEAF} fill={BRAND.leaf} />
      <path d={LEAF_RIB} stroke={BRAND.forest} strokeWidth={0.5} fill="none" strokeLinecap="round" />
    </>
  );

  const ringColor = mono ? monoColor : BRAND.gold;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      className={cn("shrink-0", className)}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title ?? undefined}
    >
      {seal ? (
        <>
          <g transform="translate(16 16) scale(0.78) translate(-16 -16.6)">{body}</g>
          <circle cx="16" cy="16" r="15.2" fill="none" stroke={ringColor} strokeWidth={0.6} />
          {RING_TICKS.map((d) => (
            <path key={d} d={d} stroke={ringColor} strokeWidth={0.6} strokeLinecap="round" />
          ))}
        </>
      ) : (
        body
      )}
    </svg>
  );
}

export function Wordmark({ className, size = 26 }: { className?: string; size?: number }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <Emblem size={Math.round(size * 1.05)} title={null} />
      <span className="font-serif leading-none tracking-[-0.02em] text-fg" style={{ fontSize: size }}>
        lychee
      </span>
    </span>
  );
}
