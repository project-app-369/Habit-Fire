"use client";

import { useLayoutEffect, useMemo, useRef, type CSSProperties } from "react";
import { addDays } from "@habit-fire/core";
import { datesBetween, type DayKind, type Period } from "@/lib/history";
import { useI18n } from "@/lib/i18n";

/**
 * The period's days as dots. Week: one row of seven with weekday letters. Month: a Monday-first
 * calendar of short cells with the day's number. Year: week columns that scroll sideways, opened
 * at the latest weeks, centred when they fit; any range works, so a custom range of several years
 * is one long map with the year over each January. Month labels take no width, so every column
 * is one dot wide.
 */
export function DotMap({
  period,
  range,
  today,
  color,
  kindOf,
  picked,
  onPick,
  numbered = false,
}: {
  period: Period;
  range: { from: string; to: string };
  today: string;
  color: string;
  kindOf: (date: string) => DayKind;
  picked: string | null;
  onPick: (d: string | null) => void;
  /** Week only: the day's number inside each dot. */
  numbered?: boolean;
}) {
  const { m, fmt } = useI18n();
  const scroller = useRef<HTMLDivElement>(null);
  const days = useMemo(() => datesBetween(range.from, range.to), [range.from, range.to]);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    // Open the year at today's week (or the end of a past year), again when the card changes width.
    const open = () => {
      const target = el.querySelector<HTMLElement>("[data-today]");
      if (!target) el.scrollLeft = el.scrollWidth;
      else el.scrollLeft += target.getBoundingClientRect().left - el.getBoundingClientRect().left - el.clientWidth + 40;
    };
    open();
    let width = el.clientWidth;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth !== width) {
        width = el.clientWidth;
        open();
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [period, range.from, range.to]);

  const dot = (d: string, extra = "", label?: string) => {
    const k = kindOf(d);
    return (
      <button
        key={d}
        type="button"
        className={`dot ${extra}`}
        data-kind={k}
        data-picked={picked === d || undefined}
        data-today={d === today || undefined}
        style={k === "done" ? ({ "--dot-fill": color, background: "var(--dot-fill)" } as CSSProperties) : undefined}
        onClick={() => onPick(picked === d ? null : d)}
        aria-label={fmt.weekdayDate(d)}
        aria-pressed={picked === d}
      >
        {label}
      </button>
    );
  };

  if (period === "week") {
    return (
      <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
        {days.map((d, i) => (
          <div key={d} className="flex flex-col items-center gap-1">
            <span className={`text-[10px] leading-tight ${d === today ? "font-semibold text-zinc-200" : "text-zinc-500"}`}>
              {m.weekdays.tiny[WEEKDAYS[i]!]}
            </span>
            {dot(d, numbered ? "dot-lg dot-labeled" : "dot-lg", numbered ? String(Number(d.slice(8))) : undefined)}
          </div>
        ))}
      </div>
    );
  }

  if (period === "month") {
    const lead = (new Date(`${range.from}T00:00:00Z`).getUTCDay() + 6) % 7;
    // Monday-first calendar: weekday letters on top, short cells with the day's number.
    return (
      <div className="month-cal grid grid-cols-7 gap-[3px] min-[400px]:gap-1 sm:gap-1.5">
        {WEEKDAYS.map((w) => (
          <span key={w} className="text-center text-[10px] leading-tight text-zinc-500">
            {m.weekdays.tiny[w]}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={`l${i}`} />
        ))}
        {days.map((d) => dot(d, "dot-num", String(Number(d.slice(8)))))}
      </div>
    );
  }

  const first = addDays(range.from, -((new Date(`${range.from}T00:00:00Z`).getUTCDay() + 6) % 7));
  const cols: string[][] = [];
  for (let c = first; c <= range.to; c = addDays(c, 7)) cols.push(Array.from({ length: 7 }, (_, r) => addDays(c, r)));
  // Longer than a calendar year: a row of year labels over the first column and each January.
  const multiYear = range.from.slice(0, 4) !== range.to.slice(0, 4);
  return (
    <div ref={scroller} className="-mx-1 overflow-x-auto px-1" data-no-swipe>
      <div className="mx-auto flex w-max gap-[3px]">
        {cols.map((week, i) => {
          const monthStart = week.find((d) => d.endsWith("-01") && d >= range.from && d <= range.to);
          // The year over the first column, each January and each July, so a scrolled window always shows one.
          const yearStart = multiYear && (i === 0 ? range.from.slice(0, 4) : monthStart && /-0[17]-01$/.test(monthStart) ? monthStart.slice(0, 4) : null);
          return (
            <div key={week[0]} className="flex flex-col gap-[3px]">
              {multiYear && (
                <span className="h-3 w-0 overflow-visible whitespace-nowrap font-display text-[10px] font-bold leading-none text-zinc-300">{yearStart || ""}</span>
              )}
              <span className="h-3.5 w-0 overflow-visible whitespace-nowrap text-[9px] font-semibold leading-none text-zinc-500">{monthStart ? fmt.monthTiny(monthStart) : ""}</span>
              {week.map((d) => (d < range.from || d > range.to ? <span key={d} className="dot-sm" /> : dot(d, "dot-sm")))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
