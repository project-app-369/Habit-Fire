"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ProfileData } from "@/lib/api";
import { HEAT, RHYTHM_COLOR } from "@/lib/palette";
import { useI18n } from "@/lib/i18n";

type Day = ProfileData["heatmap"][number];

/** Smallest dot for the one-row layout; below this the year splits into two rows. */
const MIN_DOT = 10;
/** Width of the weekday label column, including its gap to the grid. */
const LABEL_COL = 26;
const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

/**
 * Day history: one square per day, coloured by the day's rhythm, one column per Mon..Sun week.
 * The grid always fills the card's width and never scrolls: one row of weeks on wide screens,
 * and on phones the year splits into two rows stacked on top of each other (older half first).
 */
export function DayHistory({ days }: { days: Day[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [rows, setRows] = useState(1);

  const weeks = useMemo(() => {
    if (days.length === 0) return [];
    const first = new Date(`${days[0]!.date}T00:00:00Z`).getUTCDay();
    const pad = (first + 6) % 7;
    const cells: (Day | null)[] = [...Array.from({ length: pad }, () => null), ...days];
    const cols: (Day | null)[][] = [];
    for (let i = 0; i < cells.length; i += 7) {
      const col = cells.slice(i, i + 7);
      while (col.length < 7) col.push(null);
      cols.push(col);
    }
    return cols;
  }, [days]);

  const monthLabels = useMemo(
    () =>
      weeks.map((col, i) => {
        const firstOfMonth = col.find((d) => d && d.date.endsWith("-01"));
        // Label the first column too, unless a new month starts right after it.
        if (!firstOfMonth && i === 0 && col[0] && Number(col[0].date.slice(8, 10)) < 22) return col[0].date;
        return firstOfMonth ? firstOfMonth.date : null;
      }),
    [weeks],
  );

  useLayoutEffect(() => {
    const el = box.current;
    if (!el || weeks.length === 0) return;
    const measure = () => {
      const avail = el.clientWidth - LABEL_COL;
      const next = (avail + 3) / weeks.length - 3 >= MIN_DOT ? 1 : 2;
      setRows((prev) => (prev === next ? prev : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [weeks.length]);

  const half = Math.ceil(weeks.length / 2);
  const bands: [number, number][] = rows === 1 ? [[0, weeks.length]] : [[0, half], [half, weeks.length]];
  const gap = rows === 1 ? 3 : 2;

  return (
    <div ref={box} className="flex w-full flex-col gap-3">
      {bands.map(([from, to]) => (
        <Band key={from} weeks={weeks.slice(from, to)} labels={monthLabels.slice(from, to)} cols={half} fill={rows === 1} gap={gap} offset={from} />
      ))}
    </div>
  );
}

/** One row of weeks with its month labels and weekday column. */
function Band({
  weeks,
  labels,
  cols,
  fill,
  gap: GAP,
  offset,
}: {
  weeks: (Day | null)[][];
  labels: (string | null)[];
  cols: number;
  fill: boolean;
  gap: number;
  offset: number;
}) {
  const { m, fmt } = useI18n();
  // Both phone rows use the same column count so their squares line up.
  const columns = `repeat(${fill ? weeks.length : cols}, minmax(0, 1fr))`;
  // Phone rows are narrow: use the tiny month label so neighbours don't run together.
  const monthLabels = labels.map((date) => (date ? (fill ? fmt.month(date) : fmt.monthTiny(date)) : null));
  return (
    <div className="w-full">
      <div className="flex w-full" style={{ gap: GAP }}>
        <div className="grid shrink-0 pr-1" style={{ width: LABEL_COL - GAP, gridTemplateRows: `14px repeat(7, minmax(0, 1fr))`, rowGap: GAP }}>
          <span />
          {WEEKDAYS.map((w, i) => (
            <span key={w} className="flex h-0 items-center self-center overflow-visible text-[9px] leading-none text-zinc-500">
              {i % 2 === 0 ? m.weekdays.short[w] : ""}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="grid h-[14px]" style={{ gridTemplateColumns: columns, columnGap: GAP, marginBottom: GAP }}>
            {monthLabels.map((label, i) => (
              <span key={i} className="overflow-visible whitespace-nowrap text-[10px] leading-none text-zinc-500">
                {label}
              </span>
            ))}
          </div>
          <div className="grid" style={{ gridTemplateColumns: columns, columnGap: GAP }}>
            {weeks.map((week, wi) => (
              <div key={wi} className="grid" style={{ rowGap: GAP }}>
                {week.map((d, di) =>
                  d ? (
                    <span
                      key={d.date}
                      style={{
                        background: d.rhythm ? RHYTHM_COLOR[d.rhythm] : HEAT[0],
                        animationDelay: `${Math.min((wi + offset) * 12 + di * 4, 700)}ms`,
                      }}
                      title={`${fmt.weekdayDate(d.date)}: ${d.rhythm ? m.rhythm.legend[d.rhythm as keyof typeof m.rhythm.legend] : m.profile.noData}${d.outcome === "shielded" ? m.profile.shieldUsedSuffix : ""}`}
                      className={`animate-dot-in aspect-square w-full rounded-[3px] ${d.outcome === "shielded" ? "border border-info" : ""}`}
                    />
                  ) : (
                    <span key={`pad-${di}`} className="aspect-square w-full" />
                  ),
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
