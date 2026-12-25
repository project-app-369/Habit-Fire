"use client";

import type { ReactNode } from "react";
import { Fold } from "./ui/Fold";

export type SubNavItem<K extends string> = { key: K; label: ReactNode; count?: number; danger?: boolean };

/**
 * Secondary filter bar inside a tab (Habits: Active / Archived, Tasks: smart lists).
 * Same chip on every tab. No sideways scrolling: the chips stretch to the full width,
 * and when there are more than four they split into two rows of equal width.
 */
export function SubNav<K extends string>({
  items,
  value,
  onChange,
  label,
  className = "",
  fold = true,
}: {
  items: SubNavItem<K>[];
  value: K | null;
  onChange: (key: K) => void;
  label: string;
  className?: string;
  /** Collapse to the chosen chip (default). Tasks keeps every chip in one row. */
  fold?: boolean;
}) {
  const cols = items.length <= 4 ? items.length : Math.ceil(items.length / 2);
  const current = items.find((it) => it.key === value);
  return (
    <Fold folded={fold && Boolean(current) && items.length > 1} label={`${label}: ${typeof current?.label === "string" ? current.label : ""}`} chip={current?.label}>
    <div role="tablist" aria-label={label} className={`subnav ${className}`} style={{ ["--subnav-cols" as string]: cols, ["--subnav-all" as string]: items.length }}>
      {items.map((it) => {
        const active = it.key === value;
        return (
          <button
            key={it.key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(it.key)}
            className={`subnav-chip ${active ? "subnav-chip-active" : it.danger ? "subnav-chip-danger" : ""}`}
          >
            <span className="min-w-0">{it.label}</span>
            {it.count !== undefined && it.count > 0 && <span className="tabular-nums opacity-70">{it.count}</span>}
          </button>
        );
      })}
    </div>
    </Fold>
  );
}
