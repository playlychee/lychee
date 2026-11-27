import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function SectionHeader({
  index,
  eyebrow,
  title,
  lead,
  aside,
  className,
  as: As = "h2",
}: {
  index?: string;
  eyebrow?: string;
  title: ReactNode;
  lead?: ReactNode;
  aside?: ReactNode;
  className?: string;
  as?: "h1" | "h2";
}) {
  return (
    <header className={cn("flex flex-col gap-4 md:flex-row md:items-end md:justify-between", className)}>
      <div className="max-w-[640px]">
        {(eyebrow || index) && (
          <div className="eyebrow flex items-center gap-3">
            {index && <span className="text-fg-3">{index}</span>}
            {index && eyebrow && <span className="h-px w-6 bg-line-2" aria-hidden />}
            {eyebrow && <span>{eyebrow}</span>}
          </div>
        )}
        <As className={cn("t-title", (eyebrow || index) && "mt-3")}>{title}</As>
        {lead && <p className="t-lead mt-3 max-w-[560px]">{lead}</p>}
      </div>
      {aside && <div className="shrink-0">{aside}</div>}
    </header>
  );
}

export function Section({ id, children, className }: { id?: string; children: ReactNode; className?: string }) {
  return (
    <section id={id} className={cn("page mt-24 scroll-mt-24 sm:mt-32", className)}>
      {children}
    </section>
  );
}
