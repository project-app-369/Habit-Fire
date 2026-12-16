"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

/**
 * Wraps any single-choice control (tabs, chips, icon switches) so that it shows only the chosen option as one chip.
 * Tapping the chip unfolds the whole control in its place; choosing an option, Escape or a tap outside folds it back.
 * `chip` is what the chosen option looks like (its icon or label). With `folded={false}` (nothing chosen, or only
 * one option) the control is simply shown open.
 */
export function Fold({
  chip,
  label,
  folded = true,
  children,
  className = "",
  chipClassName = "",
}: {
  chip: ReactNode;
  /** Accessible name of the chip, e.g. "Period: Year". */
  label: string;
  folded?: boolean;
  children: ReactNode;
  className?: string;
  chipClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const chipRef = useRef<HTMLButtonElement>(null);
  const showChip = folded && !open;

  useEffect(() => {
    if (!open) return;
    const root = wrap.current;
    root?.querySelector<HTMLElement>('[aria-selected="true"],[aria-checked="true"],[data-on="true"]')?.focus({ preventScroll: true });
    const away = (e: PointerEvent) => {
      if (!root?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      requestAnimationFrame(() => chipRef.current?.focus({ preventScroll: true }));
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  if (showChip)
    return (
      <div ref={wrap} className={className}>
        <button
          ref={chipRef}
          type="button"
          aria-expanded={false}
          aria-label={label}
          title={label}
          onClick={() => setOpen(true)}
          className={`seg-chip ${chipClassName}`}
          data-no-swipe
        >
          <span className="seg-chip-label">{chip}</span>
          <ChevronDown className="seg-chip-caret" aria-hidden />
        </button>
      </div>
    );

  return (
    <div
      ref={wrap}
      className={`seg-open ${className}`}
      // A click on an option inside the control folds it again (after the option's own handler ran).
      onClick={(e) => {
        if (folded && (e.target as HTMLElement).closest("button")) {
          setOpen(false);
          requestAnimationFrame(() => chipRef.current?.focus({ preventScroll: true }));
        }
      }}
    >
      {children}
    </div>
  );
}
