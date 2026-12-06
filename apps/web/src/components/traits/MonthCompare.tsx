"use client";

import type { CSSProperties } from "react";
import { TRAITS, classifyTrend, traitShort } from "@habit-fire/core";
import { TraitIcon } from "../art/TraitIcon";
import { COMPARE_STYLES } from "./TraitRadar";
import { TrendBadge } from "./TrendBadge";
import { useI18n } from "@/lib/i18n";
import { traitColor } from "@/lib/palette";

/** How many months can be on the radar at once: the one in focus plus up to three to compare. */
export const MAX_COMPARE_MONTHS = 4;

/**
 * Month picker for the radar: one chip per recent month. The newest picked month is the
 * filled shape, the others are outlines. Tapping a picked month removes it (one always stays);
 * picking a fifth drops the oldest picked one.
 */
export function MonthChips({
  months,
  selected,
  current,
  onChange,
}: {
  months: string[];
  selected: string[];
  current: string;
  onChange: (next: string[]) => void;
}) {
  const { m, fmt } = useI18n();
  const order = [...selected].sort().reverse();
  function toggle(month: string) {
    if (selected.includes(month)) {
      if (selected.length > 1) onChange(selected.filter((x) => x !== month));
      return;
    }
    const next = [...selected, month].sort();
    onChange(next.length > MAX_COMPARE_MONTHS ? next.slice(next.length - MAX_COMPARE_MONTHS) : next);
  }
  return (
    <div className="flex w-full flex-col gap-1.5">
      <span className="flex items-baseline justify-between gap-2 text-[11px] text-zinc-500">
        <span>{m.traitsPage.pickMonths}</span>
        <span className="tabular-nums">
          {selected.length}/{MAX_COMPARE_MONTHS}
        </span>
      </span>
      <div className="grid grid-cols-6 gap-1" role="group" aria-label={m.traitsPage.pickMonths}>
        {months.map((month) => {
          const rank = order.indexOf(month);
          const on = rank >= 0;
          const style = rank > 0 ? COMPARE_STYLES[Math.min(rank - 1, COMPARE_STYLES.length - 1)] : null;
          return (
            <button
              key={month}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(month)}
              title={fmt.monthYear(`${month}-01`)}
              className={`flex min-h-9 flex-col items-center justify-center rounded-lg border px-0.5 text-xs leading-tight transition-colors ${
                rank === 0
                  ? "border-accent bg-accent/15 font-semibold text-zinc-100"
                  : on
                    ? "border-zinc-500 text-zinc-200"
                    : "border-line text-zinc-500 hover:border-zinc-600 hover:text-zinc-300"
              }`}
            >
              <span>{fmt.month(`${month}-01`)}</span>
              {month === current && <span className="text-[9px] font-normal text-zinc-500">{m.traitsPage.nowShort}</span>}
              {style && <span className="mt-0.5 block h-0 w-5 border-t-2" style={{ borderColor: style.color, borderTopStyle: rank === 1 ? "dashed" : "dotted" }} />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** One legend row: the filled shape, or an outline in COMPARE_STYLES[styleIndex]. */
export interface LegendItem {
  key: string;
  label: string;
  tag?: string;
  styleIndex?: number;
}

/** Legend under the radar: a swatch per drawn shape, the filled one first. */
export function RadarLegend({ items }: { items: LegendItem[] }) {
  return (
    <ul className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] text-zinc-400">
      {items.map((it) => {
        const style = it.styleIndex != null ? COMPARE_STYLES[Math.min(it.styleIndex, COMPARE_STYLES.length - 1)]! : null;
        return (
          <li key={it.key} className="flex items-center gap-1.5">
            <svg width="18" height="8" aria-hidden>
              {style ? (
                <line x1="1" y1="4" x2="17" y2="4" stroke={style.color} strokeOpacity={style.opacity} strokeDasharray={style.dash} strokeWidth="1.6" />
              ) : (
                <rect x="1" y="1" width="16" height="6" rx="2" fill="var(--accent)" fillOpacity="0.3" stroke="var(--accent)" strokeWidth="1.4" />
              )}
            </svg>
            {it.label}
            {it.tag && <span className="text-zinc-500">{it.tag}</span>}
          </li>
        );
      })}
    </ul>
  );
}

/** Legend for the month radar: newest picked month (filled) first. */
export function MonthLegend({ selected, current }: { selected: string[]; current: string }) {
  const { m, fmt } = useI18n();
  const items = [...selected]
    .sort()
    .reverse()
    .map((month, i) => ({
      key: month,
      label: fmt.monthYear(`${month}-01`),
      tag: month === current ? m.traitsPage.paceTag : undefined,
      styleIndex: i > 0 ? i - 1 : undefined,
    }));
  return <RadarLegend items={items} />;
}

/** Per-trait XP in the period in focus (a) against the period it is compared with (b). */
export function TraitDeltas({ title, values }: { title: string; values: Record<string, { a: number; b: number }> }) {
  const { m } = useI18n();
  const rows = TRAITS.map((t) => {
    const a = Math.round(values[t.key]?.a ?? 0);
    const b = Math.round(values[t.key]?.b ?? 0);
    return { t, a, b, trend: classifyTrend(a, b) };
  });
  return (
    <div className="@container flex w-full flex-col gap-1.5 border-t border-line pt-3">
      <h3 className="meta">{title}</h3>
      <ul className="grid grid-cols-1 gap-x-4 gap-y-1 @md:grid-cols-2">
        {rows.map(({ t, a, b, trend }) => (
          <li key={t.key} className="flex min-w-0 items-center gap-1.5 text-xs" style={{ "--trait": traitColor(t.key) } as CSSProperties}>
            <TraitIcon trait={t.key} size={14} />
            <span className="min-w-0 flex-1 truncate" style={{ color: "var(--trait)" }}>{traitShort(m, t.key)}</span>
            <span className="shrink-0 tabular-nums text-zinc-500">
              {b}
              <span className="text-zinc-600"> → </span>
              <span className="text-zinc-200">{a}</span>
            </span>
            <TrendBadge trend={trend} compact title={`${a} / ${b} XP`} />
          </li>
        ))}
      </ul>
    </div>
  );
}
