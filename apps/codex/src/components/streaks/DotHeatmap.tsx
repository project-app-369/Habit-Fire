"use client";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { dotWeeks, dotView } from "@/lib/dot-history";
import { addDays } from "@habit-fire/core";
import { useLocale } from "@/components/i18n/LocaleProvider";

export type DotValue = {
  value: number;
  detail?: string;
  rest?: boolean;
  level?: number;
  completed?: boolean;
};
export function DotHeatmap({
  from,
  to,
  today,
  values,
  scroll = false,
  label = "Day history",
  onSelect,
}: {
  from: string;
  to: string;
  today: string;
  values: ReadonlyMap<string, DotValue>;
  scroll?: boolean;
  label?: string;
  onSelect?: (date: string) => void;
}) {
  const { t, localeTag } = useLocale();
  const dateFormatter = useMemo(() => new Intl.DateTimeFormat(localeTag, {
    year: "numeric", month: "long", day: "numeric", weekday: "short",
  }), [localeTag]);
  const weekdayFormatter = useMemo(() => new Intl.DateTimeFormat(localeTag, { weekday: "narrow" }), [localeTag]);
  const weeks = useMemo(() => dotWeeks(from, to), [from, to]);
  const view = dotView(from, to);
  const horizontal = scroll && view === "year";
  const viewport = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!horizontal || !viewport.current) return;
    const column = weeks.findIndex((week) => week.includes(today));
    viewport.current.scrollLeft =
      column >= 0
        ? Math.max(0, (column + 1) * 13 - viewport.current.clientWidth)
        : viewport.current.scrollWidth;
  }, [horizontal, from, to, today, weeks]);
  const [selected, setSelected] = useState<string | null>(null);
  useEffect(() => setSelected(null), [from, to]);
  const max = Math.max(1, ...Array.from(values.values(), (v) => v.value));
  const dateLabel = (date: string) =>
    `${dateFormatter.format(new Date(`${date}T12:00:00Z`))}: ${values.get(date)?.detail ?? `${values.get(date)?.value ?? 0} ${t("check-ins")}`}`;
  // A full year fits on one row from tablet width up; phones split it into two rows.
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 640px)");
    const update = () => setWide(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const half = Math.ceil(weeks.length / 2);
  const bands =
    !scroll && !wide && weeks.length > 30
      ? [weeks.slice(0, half), weeks.slice(half)]
      : [weeks];
  function renderDay(date: string | null, index: number) {
    if (!date)
      return (
        <span
          key={index}
          className={
            view === "year" ? "history-dot is-empty" : "dot-calendar-empty"
          }
          aria-hidden
        />
      );
    const entry = values.get(date);
    const accessibleDate = dateLabel(date);
    const level =
      entry?.level ??
      (entry?.value
        ? Math.max(1, Math.min(4, Math.ceil((entry.value / max) * 4)))
        : 0);
    const dot = (
      <button
        key={date}
        type="button"
        className={`history-dot dot-level-${level} ${entry?.completed && !entry.value ? "is-complete-no-focus" : ""} ${entry?.rest ? "is-rest" : ""} ${date > today ? "is-future" : ""} ${selected === date ? "is-selected" : ""}`}
        data-date={date}
        tabIndex={
          date ===
          (selected ??
            (today >= from && today <= to ? today : to < today ? to : from))
            ? 0
            : -1
        }
        title={accessibleDate}
        aria-label={accessibleDate}
        aria-pressed={selected === date}
        disabled={date > today}
        onKeyDown={(e) => {
          const offset = {
            ArrowLeft: view === "year" ? -7 : -1,
            ArrowRight: view === "year" ? 7 : 1,
            ArrowUp: view === "year" ? -1 : -7,
            ArrowDown: view === "year" ? 1 : 7,
          }[e.key];
          if (offset === undefined) return;
          e.preventDefault();
          e.stopPropagation();
          const next = addDays(date, offset);
          if (next < from || next > to || next > today) return;
          setSelected(next);
          onSelect?.(next);
          viewport.current
            ?.querySelector<HTMLButtonElement>(`[data-date="${next}"]`)
            ?.focus();
        }}
        onClick={(e) => {
          e.stopPropagation();
          setSelected(date);
          onSelect?.(date);
        }}
      >
        {view !== "year" && (
          <span aria-hidden>
            {view === "week"
              ? weekdayFormatter.format(new Date(`${date}T12:00:00Z`))
              : Number(date.slice(-2))}
          </span>
        )}
      </button>
    );
    return view === "year" ? (
      dot
    ) : (
      <div key={date} className="dot-calendar-cell">
        {dot}
      </div>
    );
  }
  return (
    <div
      className={`dot-history dot-view-${view} ${horizontal ? "dot-history-scroll" : "dot-history-fit"}`}
    >
      <div
        ref={viewport}
        className="dot-history-viewport"
        tabIndex={horizontal ? 0 : undefined}
        role="group"
        aria-label={t(label)}
        data-no-swipe
      >
        {view !== "year" ? (
          <>
            {view === "month" && (
              <p className="dot-period-caption">
                {new Date(`${from}T12:00:00Z`).toLocaleDateString(localeTag, {
                  month: "long",
                  year: "numeric",
                })}
              </p>
            )}
            <div
              className="dot-calendar"
              aria-label={t(view === "week" ? "Week" : "Month")}
            >
              {view === "month" &&
                Array.from({ length: 7 }, (_, i) => (
                  <span
                    key={`weekday-${i}`}
                    className="dot-calendar-weekday"
                    aria-hidden
                  >
                    {new Date(Date.UTC(2026, 10, 23 + i)).toLocaleDateString(
                      localeTag,
                      { weekday: "narrow" },
                    )}
                  </span>
                ))}
              {weeks.flat().map(renderDay)}
            </div>
          </>
        ) : (
          <div className="dot-history-bands">
            {bands.map((columns, band) => (
              <div
                className="dot-history-band"
                key={band}
                style={{ "--band-columns": columns.length } as CSSProperties}
              >
                {!scroll && (
                  <div className="dot-weekdays" aria-hidden>
                    {Array.from({ length: 7 }, (_, i) => (
                      <span key={i}>
                        {i % 2 === 0
                          ? new Date(
                              Date.UTC(2026, 10, 23 + i),
                            ).toLocaleDateString(localeTag, {
                              weekday: "narrow",
                            })
                          : ""}
                      </span>
                    ))}
                  </div>
                )}
                <div
                  className="dot-columns"
                  style={{ "--dot-columns": columns.length } as CSSProperties}
                >
                  {columns.map((column, ci) => {
                    const first =
                      column.find((date) => date?.endsWith("-01")) ??
                      (ci === 0 ? column.find(Boolean) : null);
                    return (
                      <div className="dot-column" key={ci}>
                        <span className="dot-month" aria-hidden>
                          {first && (ci === 0 || ci < columns.length - 2)
                            ? localeTag.startsWith("vi")
                              ? `T${Number(first.slice(5, 7))}`
                              : new Date(
                                  `${first}T12:00:00Z`,
                                ).toLocaleDateString(localeTag, {
                                  month: "short",
                                })
                            : ""}
                        </span>
                        {column.map(renderDay)}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      {selected && !onSelect && (
        <p className="dot-selected" role="status">
          {dateLabel(selected)}
        </p>
      )}
    </div>
  );
}
