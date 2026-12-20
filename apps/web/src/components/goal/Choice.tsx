"use client";

import type { CSSProperties, ReactNode } from "react";

/**
 * One-of-few choice, always fully visible (the planner's goal and colour pickers must not fold
 * into a single chip). Same look as Segmented's open state, so it is identical in every edition.
 */
export function Choice<T extends string>({
  value,
  options,
  onChange,
  label,
  ariaLabel,
  perRow = 4,
}: {
  value: T;
  options: readonly { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
  label?: ReactNode;
  ariaLabel?: string;
  perRow?: number;
}) {
  const n = options.length;
  const cols = Math.ceil(n / Math.ceil(n / Math.max(1, perRow)));
  const style = { "--seg-cols": cols, "--seg-cols-wide": cols } as CSSProperties;
  const group = (
    <div role="radiogroup" aria-label={ariaLabel ?? (typeof label === "string" ? label : undefined)} className="seg" style={style} data-no-swipe>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button key={o.value} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} onClick={() => onChange(o.value)} className={`seg-btn ${on ? "seg-on" : ""}`}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
  if (!label) return group;
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs text-zinc-400">{label}</span>
      {group}
    </div>
  );
}
