"use client";
import { useEffect, useMemo, useState } from "react";
import { addDays, weekStartOf } from "@habit-fire/core";
import { api, type ActivityData } from "@/lib/api";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { DotHeatmap, type DotValue } from "./DotHeatmap";
import { Segmented } from "@/components/ui/Segmented";
import type { Lens } from "./FocusMap";

export function DayHistory({
  initial,
  lens,
}: {
  initial: ActivityData;
  lens: Lens;
}) {
  const { t, localeTag } = useLocale();
  const [year, setYear] = useState(initial.today.slice(0, 4));
  const [period, setPeriod] = useState("year");
  const [day, setDay] = useState(initial.today);
  const [source, setSource] = useState("all");
  const [data, setData] = useState<ActivityData | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    setData(null);
    setError("");
    setSelected(null);
    if (!/^\d{4}$/.test(year) || Number(year) < 2000 || Number(year) > 2100)
      return;
    api<ActivityData>(`/api/activity?year=${year}`)
      .then((next) => {
        if (active) setData(next);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [year]);
  const safeYear =
    /^\d{4}$/.test(year) && Number(year) >= 2000 && Number(year) <= 2100
      ? year
      : initial.today.slice(0, 4);
  const anchor = day.startsWith(safeYear) ? day : `${safeYear}-01-01`;
  const month = anchor.slice(0, 7);
  const last = new Date(
    Date.UTC(Number(safeYear), Number(month.slice(5, 7)), 0),
  )
    .toISOString()
    .slice(0, 10);
  const startOfWeek = weekStartOf(anchor);
  const endOfWeek = addDays(startOfWeek, 6);
  const range =
    period === "year"
      ? { from: `${safeYear}-01-01`, to: `${safeYear}-12-31` }
      : period === "month"
        ? { from: `${month}-01`, to: last }
        : {
            from:
              startOfWeek < `${safeYear}-01-01`
                ? `${safeYear}-01-01`
                : startOfWeek,
            to:
              endOfWeek > `${safeYear}-12-31` ? `${safeYear}-12-31` : endOfWeek,
          };
  const values = useMemo(
    () =>
      new Map<string, DotValue>(
        (data?.days ?? []).map((d) => {
          const minutes =
            source === "all" ? d.focusMinutes : (d.focusByHabit[source] ?? 0);
          const completed =
            source === "all"
              ? d.completedCount
              : Number(d.habitIds.includes(source));
          const highlighted =
            lens === "runs"
              ? data?.runs.some((r) => d.date >= r.start && d.date <= r.end)
              : lens === "weeks"
                ? data?.streaks.weekly.periods.some(
                    (p) => p.met && weekStartOf(d.date) === p.start,
                  )
                : lens === "months"
                  ? data?.streaks.monthly.periods.some(
                      (p) =>
                        p.met && d.date.slice(0, 7) === p.start.slice(0, 7),
                    )
                  : true;
          return [
            d.date,
            {
              value: highlighted ? minutes : 0,
              level: highlighted
                ? minutes >= 60
                  ? 4
                  : minutes >= 30
                    ? 3
                    : minutes >= 15
                      ? 2
                      : minutes > 0
                        ? 1
                        : 0
                : 0,
              completed: highlighted && completed > 0,
              detail: `${minutes} ${t("min focus")} · ${completed} ${t("check-ins")}`,
            },
          ];
        }),
      ),
    [data, source, lens, t],
  );
  const chosen = data?.days.find((d) => d.date === selected);
  return (
    <section className="card day-history-card flex min-w-0 flex-col gap-4 p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="font-display text-lg font-semibold">
          {t("Day history")}
        </h2>
        <label className="journey-field">
          {t("Year")}
          <input
            className="input history-year"
            type="number"
            min={2000}
            max={2100}
            value={year}
            onChange={(e) => setYear(e.target.value)}
          />
        </label>
      </div>
      <Segmented
        ariaLabel={t("History period")}
        value={period}
        options={[
          { value: "year", label: "Year" },
          { value: "month", label: "Month" },
          { value: "week", label: "Week" },
        ]}
        onChange={setPeriod}
      />
      {period !== "year" && (
        <label className="journey-field">
          {t(period === "month" ? "Month" : "Week containing")}
          <input
            className="input"
            type={period === "month" ? "month" : "date"}
            value={period === "month" ? month : anchor}
            onInput={(e) => {
              const value = e.currentTarget.value;
              if (value) {
                setDay(period === "month" ? `${value}-01` : value);
                setYear(value.slice(0, 4));
              }
            }}
          />
        </label>
      )}
      <label className="journey-field">
        {t("Habit")}
        <select
          className="input"
          value={source}
          onChange={(e) => setSource(e.target.value)}
        >
          <option value="all">{t("All habits and tasks")}</option>
          {(data?.habits ?? initial.habits).map((h) => (
            <option key={h.id} value={h.id}>
              {h.title}
            </option>
          ))}
        </select>
      </label>
      {error ? (
        <p role="alert">{error}</p>
      ) : !data ? (
        <p role="status">{t("Loading…")}</p>
      ) : (
        <>
          <DotHeatmap
            {...range}
            today={data.today}
            values={values}
            onSelect={setSelected}
          />
          <div className="dot-legend">
            <span>{t("Less activity")}</span>
            {[0, 1, 2, 3, 4].map((n) => (
              <span key={n} className={`history-dot dot-level-${n}`} />
            ))}
            <span>
              {t("More activity")} · 1/15/30/60 {t("min")}
            </span>
            <span className="ml-auto">{t("Tap a dot to see the date")}</span>
          </div>
          {chosen && (
            <div className="rounded-xl border border-line p-3 text-sm">
              <h3 className="font-semibold">
                {new Date(`${chosen.date}T12:00:00Z`).toLocaleDateString(
                  localeTag,
                  { year: "numeric", month: "long", day: "numeric" },
                )}
              </h3>
              <p>{values.get(chosen.date)?.detail}</p>
              <p>
                {data.habits
                  .filter((h) => chosen.habitIds.includes(h.id))
                  .map((h) => h.title)
                  .join(" · ") || t("No habit check-ins")}
              </p>
            </div>
          )}
        </>
      )}
    </section>
  );
}

export function DayHistoryPanel() {
  const { t } = useLocale();
  const [initial, setInitial] = useState<ActivityData | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    api<ActivityData>("/api/activity")
      .then((data) => {
        if (active) setInitial(data);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, []);
  return initial ? (
    <DayHistory initial={initial} lens="none" />
  ) : (
    <section className="card p-4">
      <p role={error ? "alert" : "status"}>{error || t("Loading…")}</p>
    </section>
  );
}
