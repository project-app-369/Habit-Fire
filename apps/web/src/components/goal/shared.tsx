"use client";

import type { ReactNode } from "react";
import { useI18n } from "@/lib/i18n";
import { parseNumber, type PlannerGoal } from "@habit-fire/core";

/** A text field for a number (no <input type="number">: no spinner, accepts 12,5 as well as 12.5). */
export function NumberField({
  value,
  onChange,
  label,
  hint,
  placeholder,
  error,
  autoFocus,
  onEnter,
  id,
}: {
  value: string;
  onChange: (v: string) => void;
  label: ReactNode;
  hint?: string;
  placeholder?: string;
  error?: string | null;
  autoFocus?: boolean;
  onEnter?: () => void;
  id: string;
}) {
  return (
    <label htmlFor={id} className="flex flex-col gap-1.5">
      <span className="text-xs text-zinc-400">{label}</span>
      <input
        id={id}
        className="input tabular-nums"
        type="text"
        inputMode="decimal"
        autoComplete="off"
        autoFocus={autoFocus}
        value={value}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            onEnter?.();
          }
        }}
      />
      {error ? <span className="text-xs text-red-300">{error}</span> : hint ? <span className="text-xs text-zinc-500">{hint}</span> : null}
    </label>
  );
}

/** Plain-text field. */
export function TextField({
  value,
  onChange,
  label,
  hint,
  placeholder,
  autoFocus,
  onEnter,
  id,
  maxLength = 80,
}: {
  value: string;
  onChange: (v: string) => void;
  label: ReactNode;
  hint?: string;
  placeholder?: string;
  autoFocus?: boolean;
  onEnter?: () => void;
  id: string;
  maxLength?: number;
}) {
  return (
    <label htmlFor={id} className="flex flex-col gap-1.5">
      <span className="text-xs text-zinc-400">{label}</span>
      <input
        id={id}
        className="input"
        type="text"
        autoComplete="off"
        autoFocus={autoFocus}
        maxLength={maxLength}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            onEnter?.();
          }
        }}
      />
      {hint && <span className="text-xs text-zinc-500">{hint}</span>}
    </label>
  );
}

/** Number as the person reads it, e.g. "1,200" or "12.5"; the unit follows. */
export function useAmount() {
  const { fmt } = useI18n();
  return (n: number) => fmt.number(n);
}

/** What a goal's numbers are, parsed from the text fields; null parts mean "not a number yet". */
export function parseGoalFields(start: string, target: string) {
  return { start: parseNumber(start), target: parseNumber(target) };
}

export const goalLabel = (g: Pick<PlannerGoal, "title">) => g.title.trim() || "—";
