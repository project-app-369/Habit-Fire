"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ProfileData } from "@/lib/api";
import { HEAT, RHYTHM_COLOR } from "@/lib/palette";
import { useI18n } from "@/lib/i18n";

type Day = ProfileData["heatmap"][number];

/** Smallest dot that still reads as a day; below this the grid scrolls instead of shrinking. */
const MIN_DOT = 10;
const GAP = 3;
/** Width of the weekday label column, including its gap to the grid. */
const LABEL_COL = 26;
const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

/**
 * Day history: one square per day, coloured by the day's rhythm, one column per Mon..Sun week.
 * The grid always fills the card's width. When every week fits at a readable size the squares
 * stretch to fill it; on narrow screens it scrolls sideways and opens on the newest weeks.
 */
export function DayHistory({ days }: { days: Day[] }) {
  const { m, fmt } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  const [fits, setFits] = useState(true);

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
        if (!firstOfMonth && i === 0 && col[0] && Number(col[0].date.slice(8, 10)) < 22) return fmt.month(col[0].date);
        return firstOfMonth ? fmt.month(firstOfMonth.date) : null;
      }),
    [weeks, fmt],
  );

  useLayoutEffect(() => {
    const el = box.current;
    if (!el || weeks.length === 0) return;
    const measure = () => {
      const avail = el.clientWidth - LABEL_COL;
      const next = (avail + GAP) / weeks.length - GAP >= MIN_DOT;
      setFits((prev) => (prev === next ? prev : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [weeks.length]);

  // Open on the newest weeks when the grid scrolls.
  useLayoutEffect(() => {
    const el = box.current;
    if (el && !fits) el.scrollLeft = el.scrollWidth;
  }, [fits, weeks.length]);

  const columns = fits ? `repeat(${weeks.length}, minmax(0, 1fr))` : `repeat(${weeks.length}, ${MIN_DOT + 2}px)`;

  return (
    <div ref={box} className={`w-full ${fits ? "" : "overflow-x-auto overscroll-x-contain pb-1"}`} data-no-swipe>
      <div className="flex" style={{ gap: GAP, width: fits ? "100%" : "max-content" }}>
        <div className="sticky left-0 z-10 grid shrink-0 bg-surface pr-1" style={{ width: LABEL_COL - GAP, gridTemplateRows: `14px repeat(7, 1fr)`, rowGap: GAP }}>
          <span />
          {WEEKDAYS.map((w, i) => (
            <span key={w} className="flex items-center text-[9px] leading-none text-zinc-500">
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
                        animationDelay: `${Math.min(wi * 12 + di * 4, 700)}ms`,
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
