"use client";

import { tierName, traitName, type Messages } from "@habit-fire/core";
import { useT } from "@/lib/i18n";
import dynamic from "next/dynamic";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { prefersReducedMotion } from "../motion";
import { useToast } from "../Toasts";

export type Celebration =
  | { kind: "level"; level: number }
  | { kind: "trait"; trait: string; level: number; tier: number }
  | { kind: "evolution"; trait: string; tier: number; tierName: string }
  | { kind: "perfect"; done: number; colors?: string[] }
  | { kind: "streak"; days: number }
  | { kind: "chapter"; title: string; colors?: string[] }
  | { kind: "comeback"; daysAway: number; count: number };

const Player = dynamic(() => import("./CelebrationPlayer"), { ssr: false });

/** What screen readers hear, and the toast shown instead of the clip when reduce motion is on. */
export function celebrationText(m: Messages, c: Celebration): string {
  const c_ = m.celebrate;
  switch (c.kind) {
    case "level":
      return c_.level.toast(c.level);
    case "trait":
      return c_.trait.toast(traitName(m, c.trait), c.level);
    case "evolution":
      return c_.evolution.toast(traitName(m, c.trait), tierName(m, c.tier));
    case "perfect":
      return c_.perfect.toast(c.done);
    case "streak":
      return c_.streak.toast(c.days);
    case "chapter":
      return c_.chapter.toast(c.title);
    case "comeback":
      return c_.comeback.toast(c.daysAway);
  }
}

const CelebrationContext = createContext<(c: Celebration) => void>(() => {});

/**
 * Big moments (level up, trait level or evolution, complete day, streak milestones) play a short Remotion clip
 * over the screen. One at a time, in order; tap, Escape or the clip ending closes it.
 * With reduce motion turned on they fall back to a toast.
 */
export function CelebrationProvider({ children }: { children: ReactNode }) {
  const [queue, setQueue] = useState<{ id: number; c: Celebration }[]>([]);
  const toast = useToast();
  const m = useT();
  const current = queue[0]?.c;
  const currentId = queue[0]?.id;

  const celebrate = useCallback(
    (c: Celebration) => {
      if (prefersReducedMotion()) {
        toast(c.kind === "level" ? "level" : c.kind === "evolution" ? "quest" : "xp", celebrationText(m, c));
        return;
      }
      setQueue((q) => [...q, { id: Date.now() + Math.random(), c }].slice(0, 4));
    },
    [m, toast],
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
        <div className="celebration animate-fade" role="dialog" aria-modal="false" aria-label={celebrationText(m, current)} onClick={next}>
          <p className="sr-only" aria-live="assertive">
            {celebrationText(m, current)}
          </p>
          <div className="celebration-stage">
            <Player key={currentId} celebration={current} onEnded={next} />
          </div>
          <span className="celebration-hint">{m.common.tapToContinue}</span>
        </div>
      )}
    </CelebrationContext.Provider>
  );
}

export function useCelebrate() {
  return useContext(CelebrationContext);
}
