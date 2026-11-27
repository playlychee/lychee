import type { ReactNode } from "react";
import { SectionHeader } from "./section";

export function ProsePage({
  eyebrow,
  title,
  lead,
  toc,
  draft,
  children,
}: {
  eyebrow: string;
  title: ReactNode;
  lead?: ReactNode;
  toc?: { id: string; label: string }[];
  draft?: string;
  children: ReactNode;
}) {
  return (
    <div className="page pt-12 sm:pt-16">
      <SectionHeader as="h1" eyebrow={eyebrow} title={title} lead={lead} />
      {draft && (
        <p className="mt-6 max-w-[680px] border border-gold/40 bg-gold/5 px-4 py-3 text-[13px] text-fg" style={{ borderRadius: 2 }} role="note">
          <strong className="font-medium text-gold">Draft for professional review.</strong> {draft}
        </p>
      )}
      <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-16">
        {toc ? (
          <nav aria-label="On this page" className="hidden lg:block">
            <div className="sticky top-28">
              <div className="panel-title">On this page</div>
              <ul className="mt-3 flex flex-col gap-2 border-l border-line">
                {toc.map((t) => (
                  <li key={t.id}>
                    <a href={`#${t.id}`} className="-ml-px block border-l border-transparent pl-3 text-[13px] text-fg-2 transition-colors hover:border-fg hover:text-fg">
                      {t.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </nav>
        ) : (
          <div className="hidden lg:block" />
        )}
        <article className="prose-l">{children}</article>
      </div>
    </div>
  );
}
