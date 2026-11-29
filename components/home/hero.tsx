import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Art } from "@/components/lychee/art";
import { TokenBanner } from "@/components/lychee/token-ca";
import { HeroMachine } from "./hero-machine";

export function Hero() {
  return (
    <section className="relative isolate overflow-hidden" aria-labelledby="hero-title">
      {/* painted landscape */}
      <div className="absolute inset-0 -z-10" aria-hidden>
        <div className="art-fade-bottom absolute inset-0">
          <Art name="hero-garden" priority position="58% 50%" />
        </div>
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(8,9,9,0.78)_0%,rgba(8,9,9,0.42)_38%,rgba(8,9,9,0.05)_62%,rgba(8,9,9,0.25)_100%)]" />
        <div className="absolute inset-x-0 bottom-0 h-[38%] bg-[linear-gradient(180deg,transparent,#080909)]" />
        <div className="grain absolute inset-0" />
      </div>

      <div className="page grid min-h-[620px] items-center gap-6 pb-10 pt-14 sm:min-h-[700px] lg:min-h-[760px] lg:grid-cols-[1.05fr_0.95fr] lg:pb-16 lg:pt-10">
        <div className="relative z-10 max-w-[600px]">
          <div className="eyebrow flex items-center gap-3 text-fg-1">
            <span className="h-px w-8 bg-gold/70" aria-hidden />
            The onchain gacha of Elysium
          </div>
          <h1 id="hero-title" className="t-display mt-6 [text-shadow:0_2px_24px_rgba(0,0,0,0.6)]">
            The fruit of <em className="serif-italic text-[#efe3cf]">chance.</em>
          </h1>
          <p className="t-lead mt-6 max-w-[460px] text-[#cfd0c8] [text-shadow:0_1px_10px_rgba(0,0,0,0.7)]">
            A capsule machine for discovering the tokens of Elysium. One pull opens a new possibility, with transparent odds and onchain rewards.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Link href="/play" className="btn btn-primary btn-lg">
              Enter the machine
            </Link>
            <Link href="/pool" className="btn btn-secondary btn-lg bg-bg/40 backdrop-blur-sm">
              Explore the reward pool
            </Link>
          </div>
          <TokenBanner className="mt-8 max-w-[600px]" />
          <Link href="#how-it-works" className="mt-6 inline-flex items-center gap-1.5 text-[13.5px] text-fg-1 transition-colors hover:text-fg">
            How Lychee works <ArrowRight size={13} aria-hidden />
          </Link>
        </div>
        <div className="relative z-0 mx-auto w-full max-w-[300px] sm:max-w-[360px] lg:max-w-[440px] lg:translate-y-6">
          <HeroMachine />
        </div>
      </div>
    </section>
  );
}
