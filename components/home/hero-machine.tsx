"use client";

import { motion } from "motion/react";
import { LycheeMachine } from "@/components/machine/lychee-machine";

/** The machine, lit and graded so it stands inside the painting rather than on it. */
export function HeroMachine() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.9, ease: [0.2, 0.7, 0.2, 1] }}
      className="relative"
    >
      {/* warm back-light from the painted sun */}
      <div className="pointer-events-none absolute -inset-[18%] -z-10 bg-[radial-gradient(42%_38%_at_52%_36%,rgba(240,210,156,0.20),transparent_70%)]" aria-hidden />
      <div className="[filter:saturate(0.88)_brightness(0.94)_drop-shadow(0_30px_40px_rgba(0,0,0,0.65))]">
        <LycheeMachine />
      </div>
      {/* ground mist over the plinth to seat it in the landscape */}
      <div className="pointer-events-none absolute inset-x-[-12%] bottom-[-4%] h-[16%] bg-[radial-gradient(50%_60%_at_50%_70%,rgba(8,9,9,0.95),rgba(8,9,9,0.0))]" aria-hidden />
    </motion.div>
  );
}
