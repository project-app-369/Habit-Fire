"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { useI18n } from "@/lib/i18n";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
const WEEK = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

/** Month grid starting on Monday: leading blanks (null) then every day of the month. */
function monthCells(y: number, m: number): (string | null)[] {
  const first = new Date(Date.UTC(y, m, 1)).getUTCDay(); // 0 = Sunday
  const lead = (first + 6) % 7;
  const days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => ymd(y, m, i + 1))];
}

/**
 * Date field (no native <input type="date">: its typing clamps each keystroke, it hides the
 * calendar icon in dark mode and looks different in every browser). A button with the date opens a
 * month calendar: month and year steppers, days outside `min`/`max` disabled, a Today shortcut and,
 * with `clearable`, a "No date" button. Values are "YYYY-MM-DD" ("" = no date).
 */
export function DatePicker({
  value,
  onChange,
  min,
  max,
  today,
  label,
  clearable = false,
  align = "left",
  compact = false,
  highlight,
  className = "",
}: {
  value: string;
  onChange: (day: string) => void;
  min?: string;
  max?: string;
  /** The user's logical today (defaults to this device's date). */
  today?: string;
  /** Accessible name; also the field's visible caption when `compact` is off and it is given. */
  label: string;
  clearable?: boolean;
  align?: "left" | "right" | "center";
  /** Icon-only trigger (a round button), for tight rows. */
  compact?: boolean;
  /** Compact trigger filled with the accent (default: whenever a date is set). */
  highlight?: boolean;
  className?: string;
}) {
  const { m, fmt } = useI18n();
  const now = new Date();
  const todayDay = today ?? ymd(now.getFullYear(), now.getMonth(), now.getDate());
  const [open, setOpen] = useState(false);
  /** Fixed position of the calendar, worked out from the field when it opens. */
  const [place, setPlace] = useState<{ left: number; top?: number; bottom?: number; up: boolean } | null>(null);
  const start = DAY.test(value) ? value : todayDay;
  const [view, setView] = useState({ y: Number(start.slice(0, 4)), m: Number(start.slice(5, 7)) - 1 });
  const box = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement>(null);

  // Each time it opens, show the month of the chosen date (or today).
  useEffect(() => {
    if (open) setView({ y: Number(start.slice(0, 4)), m: Number(start.slice(5, 7)) - 1 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node) && !pop.current?.contains(e.target as Node)) setOpen(false);
    };
    // The calendar floats over the page (a portal, so cards and sheets never cover it): close it when
    // the page scrolls underneath, except when the scroll happens inside it.
    const scrolled = (e: Event) => {
      if (!pop.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("scroll", scrolled, true);
    window.addEventListener("resize", scrolled);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
      window.removeEventListener("scroll", scrolled, true);
      window.removeEventListener("resize", scrolled);
    };
  }, [open]);

  // Open upwards when there is no room below (a field near the bottom of a sheet).
  useLayoutEffect(() => {
    if (!open || !box.current) {
      setPlace(null);
      return;
    }
    const r = box.current.getBoundingClientRect();
    const width = Math.min(280, window.innerWidth - 16);
    const need = 340;
    const up = r.bottom + need + 8 > window.innerHeight && r.top > need;
    const want = align === "right" ? r.right - width : align === "center" ? r.left + r.width / 2 - width / 2 : r.left;
    const left = Math.max(8, Math.min(want, window.innerWidth - width - 8));
    setPlace(up ? { left, bottom: window.innerHeight - r.top + 4, up } : { left, top: r.bottom + 4, up });
  }, [open, align]);
  useEffect(() => {
    if (place) pop.current?.querySelector<HTMLElement>('[aria-selected="true"], [data-today="true"]')?.focus({ preventScroll: true });
  }, [place]);

  const inRange = (d: string) => (!min || d >= min) && (!max || d <= max);
  const shift = (months: number) =>
    setView((v) => {
      const t = v.y * 12 + v.m + months;
      return { y: Math.floor(t / 12), m: ((t % 12) + 12) % 12 };
    });
  const monthKey = `${view.y}-${pad(view.m + 1)}`;
  // Steppers stop at the months that hold no pickable day.
  const canPrev = !min || min.slice(0, 7) < monthKey;
  const canNext = !max || max.slice(0, 7) > monthKey;
  const canPrevYear = !min || min.slice(0, 7) <= `${view.y - 1}-${pad(view.m + 1)}` || min.slice(0, 4) < String(view.y);
  const canNextYear = !max || max.slice(0, 7) >= `${view.y + 1}-${pad(view.m + 1)}` || max.slice(0, 4) > String(view.y);

  function pick(d: string) {
    setOpen(false);
    if (d !== value) onChange(d);
  }

  /** Arrow keys move between days, PageUp/PageDown between months. */
  function onGridKey(e: React.KeyboardEvent<HTMLDivElement>) {
    const cur = (e.target as HTMLElement).dataset.day;
    if (!cur) return;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!step && e.key !== "PageUp" && e.key !== "PageDown") return;
    e.preventDefault();
    const d = new Date(`${cur}T00:00:00Z`);
    if (step) d.setUTCDate(d.getUTCDate() + step);
    else d.setUTCMonth(d.getUTCMonth() + (e.key === "PageUp" ? -1 : 1));
    const next = d.toISOString().slice(0, 10);
    setView({ y: d.getUTCFullYear(), m: d.getUTCMonth() });
    requestAnimationFrame(() => pop.current?.querySelector<HTMLElement>(`[data-day="${next}"]`)?.focus());
  }

  const shown = DAY.test(value) ? fmt.longDate(value) : m.datePicker.clear;
  // Short numeric date in the field ("4/9/2026", "9/4/2026" in English), so two fit side by side at 375px.
  const short = DAY.test(value) ? new Intl.DateTimeFormat(fmt.tag, { day: "numeric", month: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`)) : m.datePicker.clear;
  // "Tháng 9, 2026" is shorter than Intl's "tháng 9 năm 2026" and fits between the steppers.
  const month = fmt.tag.startsWith("vi") ? `Tháng ${view.m + 1}, ${view.y}` : fmt.monthYear(`${view.y}-${pad(view.m + 1)}`);

  return (
    <div ref={box} className={`relative min-w-0 ${className}`}>
      {compact ? (
        <button
          type="button"
          className="date-trigger-icon"
          data-on={(highlight ?? DAY.test(value)) || undefined}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={`${label}: ${shown}`}
          title={`${label}: ${shown}`}
          onClick={() => setOpen((o) => !o)}
        >
          <CalendarDays className="h-4 w-4" aria-hidden />
        </button>
      ) : (
        <button
          type="button"
          className="input flex w-full min-w-0 items-center gap-2 text-left"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={`${label}: ${shown}`}
          onClick={() => setOpen((o) => !o)}
        >
          <CalendarDays className="h-4 w-4 shrink-0 text-accent" aria-hidden />
          <span className={`min-w-0 flex-1 truncate tabular-nums ${DAY.test(value) ? "font-semibold text-zinc-100" : "text-zinc-500"}`}>{short}</span>
        </button>
      )}
      {open && place && createPortal(
        <div
          ref={pop}
          role="dialog"
          aria-label={label}
          className="card date-pop fixed z-[90] w-[min(17.5rem,calc(100vw-1rem))] p-2 shadow-2xl shadow-black/40"
          style={{ left: place.left, top: place.top, bottom: place.bottom }}
          data-up={place.up || undefined}
        >
          <div className="flex items-center gap-0.5">
            <button type="button" className="stepper-btn h-7 w-7 shrink-0" disabled={!canPrevYear} onClick={() => shift(-12)} aria-label={m.datePicker.previousYear}>
              <ChevronsLeft className="h-4 w-4" />
            </button>
            <button type="button" className="stepper-btn h-7 w-7 shrink-0" disabled={!canPrev} onClick={() => shift(-1)} aria-label={m.datePicker.previousMonth}>
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="font-display min-w-0 flex-1 truncate text-center text-sm font-semibold text-zinc-100 tabular-nums" aria-live="polite">
              {month.charAt(0).toUpperCase() + month.slice(1)}
            </span>
            <button type="button" className="stepper-btn h-7 w-7 shrink-0" disabled={!canNext} onClick={() => shift(1)} aria-label={m.datePicker.nextMonth}>
              <ChevronRight className="h-4 w-4" />
            </button>
            <button type="button" className="stepper-btn h-7 w-7 shrink-0" disabled={!canNextYear} onClick={() => shift(12)} aria-label={m.datePicker.nextYear}>
              <ChevronsRight className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-1 grid grid-cols-7 text-center text-[11px] font-semibold text-zinc-500" aria-hidden>
            {WEEK.map((w) => (
              <span key={w} className="py-1">
                {m.weekdays.tiny[w]}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-0.5" role="grid" onKeyDown={onGridKey}>
            {monthCells(view.y, view.m).map((d, i) =>
              d ? (
                <button
                  key={d}
                  type="button"
                  className="date-cell"
                  data-day={d}
                  data-today={d === todayDay || undefined}
                  aria-selected={d === value}
                  disabled={!inRange(d)}
                  tabIndex={d === value || (!DAY.test(value) && d === todayDay) ? 0 : -1}
                  aria-label={fmt.longDate(d)}
                  onClick={() => pick(d)}
                >
                  {Number(d.slice(8))}
                </button>
              ) : (
                <span key={`b${i}`} aria-hidden />
              ),
            )}
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-line pt-1.5">
            {clearable ? (
              <button type="button" className="btn btn-ghost px-2 py-1 text-xs" onClick={() => pick("")}>
                {m.datePicker.clear}
              </button>
            ) : (
              <span />
            )}
            <button type="button" className="btn btn-ghost px-2 py-1 text-xs font-semibold text-accent" disabled={!inRange(todayDay)} onClick={() => pick(todayDay)}>
              {m.datePicker.today}
            </button>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
