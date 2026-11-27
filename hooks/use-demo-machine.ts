"use client";

import { useCallback, useRef, useState, useSyncExternalStore } from "react";
import { useConnection } from "wagmi";
import { GENESIS } from "@/config/machine";
import { commitmentFor, randomHex } from "@/lib/fairness/rng";
import { machineAvailability, resolveOutcome } from "@/lib/machine/engine";
import { demoStore, type DemoPull } from "@/lib/machine/demo-store";

export type PullPhase = "idle" | "waiting" | "mixing" | "dispensing" | "opening" | "revealed" | "error";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function useDemoState() {
  return useSyncExternalStore(demoStore.subscribe, demoStore.get, demoStore.getServer);
}

/**
 * Drives one demo pull:
 *   waiting   → commitment fetched, client seed submitted, seed revealed + checked
 *   mixing    → capsules move (only AFTER the outcome is known)
 *   dispensing→ the capsule drops
 *   opening   → the capsule opens
 *   revealed  → result shown
 * Animation never influences the outcome; skipping jumps straight to `revealed`.
 */
export function useDemoMachine() {
  const state = useDemoState();
  const { address } = useConnection();
  const [phase, setPhase] = useState<PullPhase>("idle");
  const [result, setResult] = useState<DemoPull | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [clientSeed, setClientSeed] = useState<string>("");
  const skipRef = useRef(false);
  const runRef = useRef(0);
  const busy = phase !== "idle" && phase !== "revealed" && phase !== "error";

  const availability = state ? machineAvailability(state.inventory) : { open: true, emptyTiers: [] };

  const pull = useCallback(async () => {
    const s = demoStore.get();
    if (busy) return;
    if (!machineAvailability(s.inventory).open) {
      setError("The demo machine has run out of capsules in at least one tier. Reset the demo to refill it.");
      setPhase("error");
      return;
    }
    skipRef.current = false;
    const run = ++runRef.current;
    setError(null);
    setResult(null);
    setPhase("waiting");
    const seed = clientSeed || randomHex(8);
    try {
      const c = await fetch(`/api/demo/commit?session=${s.session}&nonce=${s.nonce}`);
      if (!c.ok) throw new Error(c.status === 429 ? "Too many pulls at once — wait a moment." : "The randomness beacon is unavailable.");
      const { commitment } = (await c.json()) as { commitment: string };

      const r = await fetch("/api/demo/reveal", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ session: s.session, nonce: s.nonce, clientSeed: seed }),
      });
      if (!r.ok) throw new Error(r.status === 429 ? "Too many pulls at once — wait a moment." : "The randomness beacon did not reveal.");
      const { serverSeed } = (await r.json()) as { serverSeed: string };

      const verified = (await commitmentFor(serverSeed)) === commitment;
      if (!verified) throw new Error("Revealed seed does not match its commitment. This pull was discarded.");

      const o = await resolveOutcome({ serverSeed, clientSeed: seed, nonce: s.nonce, inventory: s.inventory });
      const record: DemoPull = {
        id: `demo-${s.session.slice(0, 8)}-${s.nonce}`,
        demo: true,
        session: s.session,
        nonce: s.nonce,
        clientSeed: seed,
        serverSeed,
        commitment,
        digest: o.digest,
        rarityRoll: o.rarityRoll,
        tokenRoll: o.tokenRoll,
        rarity: o.rarity,
        token: o.token.address.toLowerCase(),
        symbol: o.token.symbol,
        quantity: o.quantity,
        inventoryBefore: s.inventory,
        wallet: address ?? null,
        at: Date.now(),
        verified,
      };
      // Outcome is final and recorded BEFORE any animation plays.
      demoStore.record(record);
      setResult(record);
      setClientSeed(randomHex(8));

      const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      const steps: [PullPhase, number][] = reduce
        ? [["opening", 300]]
        : [["mixing", 1050], ["dispensing", 650], ["opening", GENESIS.revealMs - 1700]];
      for (const [p, ms] of steps) {
        if (skipRef.current || run !== runRef.current) break;
        setPhase(p);
        await sleep(ms);
      }
      if (run === runRef.current) setPhase("revealed");
    } catch (e) {
      if (run !== runRef.current) return;
      setError(e instanceof Error ? e.message : "Something went wrong.");
      setPhase("error");
    }
  }, [busy, clientSeed, address]);

  const skip = useCallback(() => {
    skipRef.current = true;
    setPhase((p) => (p === "mixing" || p === "dispensing" || p === "opening" ? "revealed" : p));
  }, []);

  const reset = useCallback(() => {
    runRef.current++; // cancel any in-flight animation sequence
    setPhase("idle");
    setResult(null);
    setError(null);
  }, []);

  return { state, phase, result, error, pull, skip, reset, busy, availability, clientSeed, setClientSeed };
}
