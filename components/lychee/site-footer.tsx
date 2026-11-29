import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { FOOTER, SITE } from "@/config/site";
import { ACTIVE_NETWORK } from "@/config/network";
import { Art } from "./art";
import { Wordmark } from "./logo";
import { TokenPanel } from "./token-ca";
import { XIcon } from "./x-icon";

export function SiteFooter() {
  return (
    <footer className="relative isolate mt-20 overflow-hidden sm:mt-24">
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <div className="art-fade-top absolute inset-0">
          <Art name="footer-garden" position="50% 60%" />
        </div>
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(8,9,9,0.35)_0%,rgba(8,9,9,0.55)_55%,rgba(8,9,9,0.82)_100%)]" />
      </div>

      <div className="page relative">
        <div className="h-[140px] sm:h-[220px] lg:h-[300px]" />
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 border-t border-white/10 pt-10 sm:grid-cols-4 lg:grid-cols-[1.4fr_1fr_1fr_1fr_1fr]">
          <div className="col-span-2 sm:col-span-4 lg:col-span-1">
            <Wordmark size={28} />
            <p className="mt-4 max-w-[300px] text-[13.5px] leading-[22px] text-fg-1">
              Independent gacha experience built on Elysium. A capsule machine for discovering the tokens of the garden.
            </p>
            {SITE.xUrl && (
              <a href={SITE.xUrl} target="_blank" rel="noreferrer" className="mt-5 inline-flex items-center gap-2 text-[13px] text-fg-1 hover:text-fg">
                <XIcon size={13} /> Follow on X
              </a>
            )}
            <TokenPanel className="mt-6 max-w-[340px]" />
          </div>
          {FOOTER.map((col) => (
            <div key={col.title}>
              <h2 className="t-label text-fg-2">{col.title}</h2>
              <ul className="mt-4 flex flex-col gap-2.5">
                {col.links.map((l) => (
                  <li key={l.label}>
                    {"external" in l && l.external ? (
                      <a href={l.href} target="_blank" rel="noreferrer" className="group inline-flex items-center gap-1 text-[14px] text-fg-1 transition-colors hover:text-fg">
                        {l.label}
                        <ArrowUpRight size={12} className="opacity-40 transition-opacity group-hover:opacity-100" aria-hidden />
                      </a>
                    ) : (
                      <Link href={l.href} className="text-[14px] text-fg-1 transition-colors hover:text-fg">
                        {l.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-14 flex flex-col gap-3 border-t border-white/10 pb-[max(40px,env(safe-area-inset-bottom))] pt-5 text-[12.5px] text-fg-2 sm:flex-row sm:items-center sm:justify-between">
          <p>Independent gacha experience built on Elysium. Not affiliated with Kinetiq or Montra.</p>
          <p className="num">
            {ACTIVE_NETWORK.name} · chain {ACTIVE_NETWORK.chainId} · Lychee
          </p>
        </div>
      </div>
    </footer>
  );
}
