"use client";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
import { getTrait } from "@habit-fire/core";
import dynamic from "next/dynamic";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { prefersReducedMotion } from "../motion";
import { useToast } from "../Toasts";
export type Celebration =
  | {
      kind: "chapter";
      number: number;
    }
  | {
      kind: "level";
      level: number;
    }
  | {
      kind: "trait";
      trait: string;
      level: number;
      tier: number;
    }
  | {
      kind: "evolution";
      trait: string;
      tier: number;
      tierName: string;
    }
  | {
      kind: "perfect";
      done: number;
      colors?: string[];
    }
  | {
      kind: "streak";
      days: number;
    };
const Player = dynamic(() => import("./CelebrationPlayer"), { ssr: false });
/** What screen readers hear, and the toast shown instead of the clip when reduce motion is on. */
export function celebrationText(c: Celebration): string {
  switch (c.kind) {
    case "chapter":
      return `Chapter ${c.number} achieved. Take a moment to celebrate your progress.`;
    case "level":
      return `Level up! You are now level ${c.level}`;
    case "trait":
      return `${getTrait(c.trait)?.name ?? c.trait} reached level ${c.level}`;
    case "evolution":
      return `${getTrait(c.trait)?.name ?? c.trait} evolved to ${c.tierName}`;
    case "perfect":
      return `Complete day! All ${c.done} done`;
    case "streak":
      return `${c.days}-day streak!`;
  }
}
const CelebrationContext = createContext<(c: Celebration) => void>(() => {});
/**
 * Big moments (level up, trait level or evolution, complete day, streak milestones) play a short Remotion clip
 * over the screen. One at a time, in order; tap, Escape or the clip ending closes it.
 * With reduce motion turned on they fall back to a toast.
 */
export function CelebrationProvider({ children }: { children: ReactNode }) {
  const { t: tx, localeTag } = useLocale();
  const [queue, setQueue] = useState<
    {
      id: number;
      c: Celebration;
    }[]
  >([]);
  const toast = useToast();
  const current = queue[0]?.c;
  const currentId = queue[0]?.id;
  const celebrate = useCallback(
    (c: Celebration) => {
      if (prefersReducedMotion()) {
        toast(
          c.kind === "level"
            ? "level"
            : c.kind === "evolution"
              ? "quest"
              : "xp",
          celebrationText(c),
        );
        return;
      }
      setQueue((q) =>
        [...q, { id: Date.now() + Math.random(), c }].slice(0, 4),
      );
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
        <div
          className="celebration animate-fade"
          role="dialog"
          aria-modal="false"
          aria-label={celebrationText(current)}
          onClick={next}
        >
          <p className="sr-only" aria-live="assertive">
            {celebrationText(current)}
          </p>
          <div className="celebration-stage">
            <Player key={currentId} celebration={current} onEnded={next} />
          </div>
          <span className="celebration-hint">
            <LocaleText text={"Tap to continue"} />
          </span>
        </div>
      )}
    </CelebrationContext.Provider>
  );
}
export function useCelebrate() {
  return useContext(CelebrationContext);
}
