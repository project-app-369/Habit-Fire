"use client";

import { Check } from "lucide-react";
import { useFocus } from "./FocusProvider";
import { useT } from "@/lib/i18n";

/**
 * "Pomodoro 2 of 4" under the timer when the task or habit has a set number of pomodoros: a dot per
 * pomodoro (filled = done, ringed = this one), then the count. Hidden for a free timer.
 */
export function RoundDots({ className = "" }: { className?: string }) {
  const f = useFocus();
  const m = useT();
  const r = f.timer?.rounds;
  if (!r || !f.round) return null;
  const dots = r.goal <= 12;
  const current = f.timer?.phase === "focus" && !f.round.complete ? r.done : -1;
  return (
    <div className={`flex items-center gap-2 text-xs font-medium text-zinc-400 ${className}`} aria-live="polite">
      {dots && (
        <span className="flex items-center gap-1" aria-hidden>
          {Array.from({ length: r.goal }, (_, i) => (
            <span
              key={i}
              className={`h-2 w-2 rounded-full ${i < r.done ? "bg-accent" : i === current ? "ring-2 ring-inset ring-accent" : "bg-line"}`}
            />
          ))}
        </span>
      )}
      {f.round.complete ? (
        <span className="inline-flex items-center gap-1 text-accent">
          <Check className="h-3.5 w-3.5" aria-hidden /> {m.focus.roundsDoneBody(r.goal)}
        </span>
      ) : (
        <span className="tabular-nums">{m.focus.roundOf(f.round.n, f.round.of)}</span>
      )}
    </div>
  );
}
