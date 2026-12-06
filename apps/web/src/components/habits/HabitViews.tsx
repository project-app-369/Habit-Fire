"use client";

import { Check, Flame } from "lucide-react";
import { useI18n } from "@/lib/i18n";

/** Streak count with a flame, dimmed at zero. */
export function StreakBadge({ n }: { n: number }) {
  const { m } = useI18n();
  return (
    <span className={`flex shrink-0 items-center gap-0.5 text-xs font-semibold tabular-nums ${n > 0 ? "text-coin" : "text-zinc-600"}`} title={m.habits.streak(n)}>
      <Flame className="h-3.5 w-3.5" />
      {n}
    </span>
  );
}

/** Round check button: filled when done today. */
export function CheckButton({ done, busy, onClick, label }: { done: boolean; busy?: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      aria-pressed={done}
      aria-label={label}
      title={label}
      disabled={busy}
      onClick={(e) => {
        e.stopPropagation();
        e.preventDefault();
        onClick();
      }}
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 transition-all active:scale-90 ${
        done ? "border-accent bg-accent text-[var(--on-accent)]" : "border-zinc-600 text-transparent hover:border-accent hover:text-accent/60"
      } ${busy ? "opacity-60" : ""}`}
    >
      <Check className="h-4 w-4" strokeWidth={3} />
    </button>
  );
}
