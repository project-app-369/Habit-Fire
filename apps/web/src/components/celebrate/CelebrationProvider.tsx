"use client";

import dynamic from "next/dynamic";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { prefersReducedMotion } from "../motion";
import { useToast } from "../Toasts";

export type Celebration =
  | { kind: "level"; level: number }
  | { kind: "boss"; bossKey: string; bossName: string }
  | { kind: "perfect"; done: number }
  | { kind: "streak"; days: number };

const Player = dynamic(() => import("./CelebrationPlayer"), { ssr: false });

/** What screen readers hear, and the toast shown instead of the clip when reduce motion is on. */
export function celebrationText(c: Celebration): string {
  switch (c.kind) {
    case "level":
      return `Level up! You are now level ${c.level}`;
    case "boss":
      return `Boss defeated: ${c.bossName}`;
    case "perfect":
      return `Perfect day! All ${c.done} done`;
    case "streak":
      return `${c.days}-day streak!`;
  }
}

const CelebrationContext = createContext<(c: Celebration) => void>(() => {});

/**
 * Big moments (level up, boss defeated, perfect day, streak milestones) play a short Remotion clip
 * over the screen. One at a time, in order; tap, Escape or the clip ending closes it.
 * With reduce motion turned on they fall back to a toast.
 */
export function CelebrationProvider({ children }: { children: ReactNode }) {
  const [queue, setQueue] = useState<{ id: number; c: Celebration }[]>([]);
  const toast = useToast();
  const current = queue[0]?.c;
  const currentId = queue[0]?.id;

  const celebrate = useCallback(
    (c: Celebration) => {
      if (prefersReducedMotion()) {
        toast(c.kind === "level" ? "level" : c.kind === "boss" ? "quest" : "xp", celebrationText(c));
        return;
      }
      setQueue((q) => [...q, { id: Date.now() + Math.random(), c }].slice(0, 4));
    },
    [toast],
  );
  const next = useCallback(() => setQueue((q) => q.slice(1)), []);

  useEffect(() => {
    if (!current) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && next();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current, next]);

  return (
    <CelebrationContext.Provider value={celebrate}>
      {children}
      {current && (
        <div className="celebration animate-fade" role="dialog" aria-modal="false" aria-label={celebrationText(current)} onClick={next}>
          <p className="sr-only" aria-live="assertive">
            {celebrationText(current)}
          </p>
          <div className="celebration-stage">
            <Player key={currentId} celebration={current} onEnded={next} />
          </div>
          <span className="celebration-hint">Tap to continue</span>
        </div>
      )}
    </CelebrationContext.Provider>
  );
}

export function useCelebrate() {
  return useContext(CelebrationContext);
}
