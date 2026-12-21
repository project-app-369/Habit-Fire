"use client";

import { useEffect, useRef, useState } from "react";

/** Fired after sync or pull-to-refresh changed the data under the pages: they re-read, nothing remounts. */
export const DATA_CHANGED_EVENT = "hf:data-changed";

/** Tables touched by the change (empty = unknown, treat everything as possibly changed). */
export function notifyDataChanged(tables: string[] = []) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(DATA_CHANGED_EVENT, { detail: { tables } }));
}

/** Runs `cb` (a page's own loader) whenever data changed underneath it. Bursts collapse into one call. */
export function useDataChanged(cb: () => void) {
  const ref = useRef(cb);
  ref.current = cb;
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const on = () => {
      clearTimeout(t);
      t = setTimeout(() => ref.current(), 120);
    };
    window.addEventListener(DATA_CHANGED_EVENT, on);
    return () => {
      clearTimeout(t);
      window.removeEventListener(DATA_CHANGED_EVENT, on);
    };
  }, []);
}

/** A counter that goes up on every data change: put it in a fetch effect's dependencies to refetch in place. */
export function useDataRev(): number {
  const [rev, setRev] = useState(0);
  useDataChanged(() => setRev((n) => n + 1));
  return rev;
}
