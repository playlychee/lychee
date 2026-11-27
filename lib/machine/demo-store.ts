"use client";

import { randomHex } from "@/lib/fairness/rng";
import type { Rarity } from "@/config/machine";
import { freshDemoInventory, type Inventory } from "./engine";

/**
 * Demo state lives only in this browser (localStorage). It is never sent to a
 * server, never counted in protocol statistics, and always labelled DEMO.
 */

export interface DemoPull {
  id: string;
  demo: true;
  session: string;
  nonce: number;
  clientSeed: string;
  serverSeed: string;
  commitment: string;
  digest: string;
  rarityRoll: number;
  tokenRoll: number;
  rarity: Rarity;
  token: string; // lowercase address
  symbol: string;
  quantity: number;
  inventoryBefore: Inventory;
  wallet: string | null;
  at: number;
  verified: boolean;
}

export interface DemoState {
  version: 1;
  session: string;
  nonce: number;
  inventory: Inventory;
  pulls: DemoPull[];
}

const KEY = "lychee.demo.v1";
const listeners = new Set<() => void>();
let cache: DemoState | null = null;

function fresh(): DemoState {
  return { version: 1, session: randomHex(16), nonce: 0, inventory: freshDemoInventory(), pulls: [] };
}

function read(): DemoState {
  if (cache) return cache;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoState;
      if (parsed?.version === 1 && /^[0-9a-f]{32}$/.test(parsed.session)) {
        cache = parsed;
        return cache;
      }
    }
  } catch {
    /* storage unavailable — fall through to an in-memory session */
  }
  cache = fresh();
  return cache;
}

function write(next: DemoState) {
  cache = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* keep in memory only */
  }
  listeners.forEach((l) => l());
}

export const demoStore = {
  subscribe(l: () => void) {
    listeners.add(l);
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY) {
        cache = null;
        l();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(l);
      window.removeEventListener("storage", onStorage);
    };
  },
  get: read,
  getServer: (): DemoState | null => null,
  record(pull: DemoPull) {
    const s = read();
    const inv = { ...s.inventory, [pull.token]: Math.max(0, (s.inventory[pull.token] ?? 0) - 1) };
    write({ ...s, nonce: s.nonce + 1, inventory: inv, pulls: [pull, ...s.pulls].slice(0, 500) });
  },
  reset() {
    write(fresh());
  },
};
