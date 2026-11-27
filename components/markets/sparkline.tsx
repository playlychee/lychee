"use client";

import { useId } from "react";
import { useCandles } from "@/hooks/use-market";
import { cn } from "@/lib/utils";

export function SparklinePath({ values, className, height = 32 }: { values: number[]; className?: string; height?: number }) {
  const id = useId().replace(/:/g, "");
  if (values.length < 2) return <div className={cn("w-full", className)} style={{ height }} />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * 100, 30 - ((v - min) / span) * 28]);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`).join(" ");
  const trend = values[values.length - 1] >= values[0] ? "var(--up)" : "var(--down)";
  return (
    <svg viewBox="0 0 100 32" preserveAspectRatio="none" className={cn("w-full", className)} style={{ height }} aria-hidden>
      <defs>
        <linearGradient id={`${id}f`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={trend} stopOpacity={0.2} />
          <stop offset="0.55" stopColor={trend} stopOpacity={0.05} />
          <stop offset="1" stopColor={trend} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={`${d} L100 32 L0 32 Z`} fill={`url(#${id}f)`} />
      <path d={d} fill="none" stroke={trend} strokeWidth={1.4} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

/** 48h hourly USD close from Montra candles. Renders nothing rather than inventing a line. */
export function Sparkline({ address, className, height = 32, enabled = true }: { address: string; className?: string; height?: number; enabled?: boolean }) {
  const { data, isLoading } = useCandles(address, enabled);
  if (isLoading) return <div className={cn("ghost w-full opacity-60", className)} style={{ height }} />;
  if (!data || data.length < 2) return <div className={cn("flex w-full items-center text-[10px] text-fg-3", className)} style={{ height }}>no history</div>;
  return <SparklinePath values={data.map((c) => c.close)} className={className} height={height} />;
}
