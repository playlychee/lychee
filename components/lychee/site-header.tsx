"use client";

import * as Dialog from "@radix-ui/react-dialog";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { useState } from "react";
import { NAV, SITE } from "@/config/site";
import { APP_MODE } from "@/config/machine";
import { cn } from "@/lib/utils";
import { ConnectButton } from "@/components/wallet/connect-button";
import { NetworkStatus } from "@/components/wallet/network-status";
import { Wordmark } from "./logo";
import { XIcon } from "./x-icon";

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1480px] items-center gap-4 px-4 sm:px-6">
        <Link href="/" className="flex items-center" aria-label="Lychee home">
          <Wordmark size={25} />
        </Link>
        {APP_MODE === "demo" && (
          <span className="tag hidden border-gold/40 text-gold sm:inline-flex" title="Demo mode: no real-money pulls, nothing is transferred">
            Demo
          </span>
        )}

        <nav aria-label="Primary" className="ml-4 hidden h-full items-center gap-1 lg:flex">
          {NAV.map((n) => {
            const active = isActive(pathname, n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex h-full items-center px-3 text-[13.5px] font-medium transition-colors",
                  active ? "text-fg" : "text-fg-2 hover:text-fg",
                )}
              >
                {n.label}
                {active && <span className="absolute inset-x-3 bottom-0 h-[2px] bg-fg shadow-[0_0_12px_rgba(240,239,231,0.5)]" />}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          {SITE.xUrl && (
            <a href={SITE.xUrl} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm hidden sm:inline-flex" aria-label="Lychee on X">
              <XIcon size={14} />
            </a>
          )}
          <NetworkStatus className="hidden md:inline-flex" />
          <ConnectButton />
          <Dialog.Root open={open} onOpenChange={setOpen}>
            <Dialog.Trigger className="btn btn-secondary btn-sm px-2.5 lg:hidden" aria-label="Open menu">
              <Menu size={16} />
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-50 bg-black/70" />
              <Dialog.Content className="fixed inset-x-0 top-0 z-50 border-b border-line-2 bg-bg-1 pb-6">
                <Dialog.Title className="sr-only">Menu</Dialog.Title>
                <div className="flex h-14 items-center justify-between px-4">
                  <Wordmark size={24} />
                  <Dialog.Close className="btn btn-ghost btn-sm" aria-label="Close menu">
                    <X size={18} />
                  </Dialog.Close>
                </div>
                <nav aria-label="Mobile" className="flex flex-col px-4">
                  {[...NAV, { href: "/portfolio", label: "Portfolio" }, { href: "/faq", label: "FAQ" }].map((n) => (
                    <Link
                      key={n.href}
                      href={n.href}
                      onClick={() => setOpen(false)}
                      aria-current={isActive(pathname, n.href) ? "page" : undefined}
                      className={cn(
                        "flex h-12 items-center justify-between border-b border-line font-serif text-[22px]",
                        isActive(pathname, n.href) ? "text-fg" : "text-fg-1",
                      )}
                    >
                      {n.label}
                      <span className="num text-[11px] text-fg-3">{n.href}</span>
                    </Link>
                  ))}
                </nav>
                <div className="mt-5 flex items-center gap-2 px-4">
                  <NetworkStatus />
                  {APP_MODE === "demo" && <span className="tag border-gold/40 text-gold">Demo mode</span>}
                </div>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </div>
      </div>
    </header>
  );
}
