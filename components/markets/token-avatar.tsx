"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

/** Token artwork from the market data source, with a quiet monogram fallback. */
export function TokenAvatar({ src, symbol, size = 32, className }: { src?: string | null; symbol: string; size?: number; className?: string }) {
  const [failed, setFailed] = useState(false);
  const style = { width: size, height: size, borderRadius: 2 };
  if (!src || failed) {
    return (
      <span
        className={cn("inline-flex shrink-0 items-center justify-center border border-line-2 bg-bg-2 font-serif text-fg-1", className)}
        style={{ ...style, fontSize: size * 0.42 }}
        aria-hidden
      >
        {symbol.slice(0, 1).toUpperCase()}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={cn("shrink-0 bg-bg-2 object-cover", className)}
      style={style}
    />
  );
}
