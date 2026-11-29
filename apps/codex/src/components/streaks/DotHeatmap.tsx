"use client";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { dotWeeks } from "@/lib/dot-history";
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
  const weeks = useMemo(() => dotWeeks(from, to), [from, to]);
  const viewport = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!scroll || !viewport.current) return;
    const column = weeks.findIndex((week) => week.includes(today));
    viewport.current.scrollLeft =
      column >= 0
        ? Math.max(0, (column + 1) * 13 - viewport.current.clientWidth)
        : viewport.current.scrollWidth;
  }, [scroll, from, to, today, weeks]);
  const [selected, setSelected] = useState<string | null>(null);
  useEffect(() => setSelected(null), [from, to]);
  const max = Math.max(1, ...Array.from(values.values(), (v) => v.value));
  const dateLabel = (date: string) =>
    `${new Date(`${date}T12:00:00Z`).toLocaleDateString(localeTag, { year: "numeric", month: "long", day: "numeric", weekday: "short" })}: ${values.get(date)?.detail ?? `${values.get(date)?.value ?? 0} ${t("check-ins")}`}`;
  const half = Math.ceil(weeks.length / 2);
  const bands =
    !scroll && weeks.length > 30
      ? [weeks.slice(0, half), weeks.slice(half)]
      : [weeks];
  return (
    <div
      className={`dot-history ${scroll ? "dot-history-scroll" : "dot-history-fit"}`}
    >
      <div
        ref={viewport}
        className="dot-history-viewport"
        tabIndex={scroll ? 0 : undefined}
        role="group"
        aria-label={t(label)}
        data-no-swipe
      >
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
                          ).toLocaleDateString(localeTag, { weekday: "narrow" })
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
                            : new Date(`${first}T12:00:00Z`).toLocaleDateString(
                                localeTag,
                                { month: "short" },
                              )
                          : ""}
                      </span>
                      {column.map((date, ri) => {
                        if (!date)
                          return (
                            <span key={ri} className="history-dot is-empty" />
                          );
                        const entry = values.get(date);
                        const level =
                          entry?.level ??
                          (entry?.value
                            ? Math.max(
                                1,
                                Math.min(4, Math.ceil((entry.value / max) * 4)),
                              )
                            : 0);
                        return (
                          <button
                            key={date}
                            type="button"
                            className={`history-dot dot-level-${level} ${entry?.completed && !entry.value ? "is-complete-no-focus" : ""} ${entry?.rest ? "is-rest" : ""} ${date > today ? "is-future" : ""} ${selected === date ? "is-selected" : ""}`}
                            data-date={date}
                            tabIndex={
                              date ===
                              (selected ??
                                (today >= from && today <= to
                                  ? today
                                  : to < today
                                    ? to
                                    : from))
                                ? 0
                                : -1
                            }
                            title={dateLabel(date)}
                            aria-label={dateLabel(date)}
                            aria-pressed={selected === date}
                            disabled={date > today}
                            onKeyDown={(e) => {
                              const offset = {
                                ArrowLeft: -7,
                                ArrowRight: 7,
                                ArrowUp: -1,
                                ArrowDown: 1,
                              }[e.key];
                              if (offset === undefined) return;
                              e.preventDefault();
                              e.stopPropagation();
                              const next = addDays(date, offset);
                              if (next < from || next > to || next > today)
                                return;
                              setSelected(next);
                              onSelect?.(next);
                              viewport.current
                                ?.querySelector<HTMLButtonElement>(
                                  `[data-date="${next}"]`,
                                )
                                ?.focus();
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelected(date);
                              onSelect?.(date);
                            }}
                          />
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
      {selected && !onSelect && (
        <p className="dot-selected" role="status">
          {dateLabel(selected)}
        </p>
      )}
    </div>
  );
}
