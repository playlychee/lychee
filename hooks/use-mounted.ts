"use client";

import { useSyncExternalStore } from "react";

const noop = () => () => {};

/** false during SSR and hydration, true afterwards — avoids hydration mismatches for client-only data. */
export function useMounted() {
  return useSyncExternalStore(noop, () => true, () => false);
}
