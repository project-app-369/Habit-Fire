"use client";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
import {
  useId,
  useRef,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
export interface SegOption<T extends string | number> {
  value: T;
  label: ReactNode;
  /** Accessible name when the label is an icon or styled node. */
  title?: string;
  /** Extra classes for the selected state (e.g. a priority colour). */
  onClass?: string;
}
/**
 * Selector buttons: replaces <select>. All options stay visible as one segmented control.
 * Rows are balanced: phones fit at most `maxPerRow` per row (default 4), wider screens fit
 * up to `maxPerRowWide` (default 8) so short lists sit on one full-width row. Never scrolls sideways.
 */
export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  label,
  ariaLabel,
  size = "md",
  maxPerRow = 4,
  maxPerRowWide = 8,
  className = "",
}: {
  value: T;
  options: readonly SegOption<T>[];
  onChange: (v: T) => void;
  /** Visible caption above the control. */
  label?: ReactNode;
  ariaLabel?: string;
  size?: "sm" | "md";
  maxPerRow?: number;
  maxPerRowWide?: number;
  className?: string;
}) {
  const { t: tx, localeTag } = useLocale();
  const id = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const n = options.length;
  const cols = (max: number) => Math.ceil(n / Math.ceil(n / Math.max(1, max)));
  const style = {
    "--seg-cols": cols(maxPerRow),
    "--seg-cols-wide": cols(maxPerRowWide),
  } as CSSProperties;
  const selected = options.findIndex((o) => o.value === value);
  function onKey(e: KeyboardEvent, i: number) {
    const step =
      e.key === "ArrowRight" || e.key === "ArrowDown"
        ? 1
        : e.key === "ArrowLeft" || e.key === "ArrowUp"
          ? -1
          : 0;
    let next = step
      ? (i + step + n) % n
      : e.key === "Home"
        ? 0
        : e.key === "End"
          ? n - 1
          : -1;
    if (next < 0) return;
    e.preventDefault();
    onChange(options[next]!.value);
    refs.current[next]?.focus();
  }
  const group = (
    <div
      role="radiogroup"
      aria-label={ariaLabel ?? (typeof label === "string" ? label : undefined)}
      aria-labelledby={label && typeof label !== "string" ? id : undefined}
      className={`seg ${size === "sm" ? "seg-sm" : ""} ${className}`}
      style={style}
      data-no-swipe
    >
      {options.map((o, i) => {
        const on = i === selected;
        return (
          <button
            key={String(o.value)}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={o.title}
            title={o.title}
            tabIndex={on || (selected < 0 && i === 0) ? 0 : -1}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => onKey(e, i)}
            className={`seg-btn ${on ? `seg-on ${o.onClass ?? ""}` : ""}`}
          >
            {<LocaleText text={o.label} />}
          </button>
        );
      })}
    </div>
  );
  if (!label) return group;
  return (
    <div className="flex flex-col gap-1">
      <span id={id} className="text-xs text-zinc-400">
        {<LocaleText text={label} />}
      </span>
      {group}
    </div>
  );
}
