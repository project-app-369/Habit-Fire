"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { peek } from "./cache";

// useLayoutEffect warns during server rendering; the cache only exists in the browser anyway.
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * Show the cached copy of `path` before the first paint. The component keeps its own state and
 * fetch; this only seeds that state, so it starts from what the user saw last time instead of a
 * skeleton. Runs in a layout effect so server and client render the same markup (no hydration
 * mismatch) while the user still never sees the empty state when a copy exists.
 */
export function usePeek<T>(path: string | null, apply: (data: T) => void) {
  const applyRef = useRef(apply);
  applyRef.current = apply;
  useIsoLayoutEffect(() => {
    if (!path) return;
    const hit = peek<T>(path);
    if (hit !== undefined) applyRef.current(hit);
  }, [path]);
}
