"use client";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
import type { ReactNode } from "react";
export type SubNavItem<K extends string> = {
  key: K;
  label: ReactNode;
  count?: number;
  danger?: boolean;
};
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
}: {
  items: SubNavItem<K>[];
  value: K | null;
  onChange: (key: K) => void;
  label: string;
  className?: string;
}) {
  const { t: tx, localeTag } = useLocale();
  const cols = items.length <= 4 ? items.length : Math.ceil(items.length / 2);
  return (
    <div
      role="tablist"
      aria-label={label}
      className={`subnav ${className}`}
      style={{
        ["--subnav-cols" as string]: cols,
        ["--subnav-all" as string]: items.length,
      }}
    >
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
            <span className="min-w-0">{<LocaleText text={it.label} />}</span>
            {it.count !== undefined && it.count > 0 && (
              <span className="tabular-nums opacity-70">{it.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
