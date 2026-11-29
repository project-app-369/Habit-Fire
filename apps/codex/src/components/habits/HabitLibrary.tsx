"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  Flame,
  Minus,
  Plus,
  Play,
  Pencil,
  Archive,
  ArchiveRestore,
  Trash2,
} from "lucide-react";
import { addDays, diffDays, isHabitDueOn, weekStartOf } from "@habit-fire/core";
import { api, newKey, type Habit, type TodayState } from "@/lib/api";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { useToast } from "@/components/Toasts";
import { useFocus, FOCUS_LOGGED_EVENT } from "@/components/focus/FocusProvider";
import { refreshAppearance } from "@/components/Appearance";
import { ItemIcon } from "@/components/ui/IconPicker";
import { TraitChips } from "@/components/traits/TraitPicker";
import { Segmented } from "@/components/ui/Segmented";

type History = {
  today: string;
  from: string;
  to: string;
  completions: { habitId: string; date: string; isMinimum: boolean }[];
};
type Props = {
  habits: Habit[] | null;
  editing: boolean;
  refresh: () => Promise<void>;
  onEdit: (habit: Habit) => void;
  onArchive: (habit: Habit, archived: boolean) => Promise<void>;
  onRemove: (habit: Habit) => Promise<void>;
};

function monthRange(month: string) {
  if (!/^\d{4}-\d{2}$/.test(month)) return null;
  const start = `${month}-01`;
  const next = new Date(`${start}T12:00:00Z`);
  if (Number.isNaN(next.getTime())) return null;
  next.setUTCMonth(next.getUTCMonth() + 1);
  return { from: start, to: addDays(next.toISOString().slice(0, 10), -1) };
}

export function HabitLibrary({
  habits,
  editing,
  refresh,
  onEdit,
  onArchive,
  onRemove,
}: Props) {
  const { t, localeTag } = useLocale();
  const toast = useToast();
  const focus = useFocus();
  const [selected, setSelected] = useState<string | null>(null);
  const [archived, setArchived] = useState(false);
  const [period, setPeriod] = useState("month");
  const [layout, setLayout] = useState("card");
  const [anchor, setAnchor] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [history, setHistory] = useState<History | null>(null);
  const [state, setState] = useState<TodayState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [revision, setRevision] = useState(0);
  const [progressInput, setProgressInput] = useState(1);
  const detailHeading = useRef<HTMLHeadingElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const habit = habits?.find((h) => h.id === selected);
  const today = state?.today ?? history?.today ?? "";
  const range =
    period === "month"
      ? monthRange(anchor.slice(0, 7))
      : period === "week" && anchor
        ? { from: weekStartOf(anchor), to: addDays(weekStartOf(anchor), 6) }
        : period === "custom"
          ? { from, to }
          : null;
  const valid =
    range &&
    /^\d{4}-\d{2}-\d{2}$/.test(range.from) &&
    /^\d{4}-\d{2}-\d{2}$/.test(range.to) &&
    range.from <= range.to &&
    diffDays(range.from, range.to) <= 365;
  const rangeFrom = valid ? range.from : "";
  const rangeTo = valid ? range.to : "";

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const query = rangeFrom ? `?from=${rangeFrom}&to=${rangeTo}` : "";
    if (anchor && !rangeFrom) {
      setLoading(false);
      return;
    }
    Promise.all([
      api<History>(`/api/habits/history${query}`),
      api<TodayState>("/api/state"),
    ])
      .then(([data, next]) => {
        if (!active) return;
        setHistory(data);
        setState(next);
        if (!anchor) {
          setAnchor(data.today);
          setFrom(addDays(data.today, -29));
          setTo(data.today);
        }
      })
      .catch((e) => {
        if (active) {
          setError(e.message);
          setHistory(null);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [rangeFrom, rangeTo, anchor, revision, habits]);
  useEffect(() => {
    const update = () => setRevision((r) => r + 1);
    window.addEventListener(FOCUS_LOGGED_EVENT, update);
    return () => window.removeEventListener(FOCUS_LOGGED_EVENT, update);
  }, []);
  useEffect(() => {
    if (selected && !editing) detailHeading.current?.focus();
  }, [selected, editing]);
  const back = () => {
    setSelected(null);
    requestAnimationFrame(() => trigger.current?.focus());
  };
  const reload = useCallback(async () => {
    await refresh();
    setRevision((r) => r + 1);
    refreshAppearance();
  }, [refresh]);
  async function action(work: () => Promise<unknown>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await work();
      await reload();
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function check(h: Habit) {
    const item = state?.queue.find((q) => q.kind === "habit" && q.id === h.id);
    if (!item) return;
    if (h.trackingType !== "binary" && !item.done) {
      setSelected(h.id);
      return;
    }
    await action(() =>
      api("/api/completions", {
        method: item.done ? "DELETE" : "POST",
        body: {
          entityType: "habit",
          entityId: h.id,
          ...(item.done ? {} : { idempotencyKey: newKey() }),
        },
      }),
    );
  }
  const dates =
    history && valid
      ? Array.from({ length: diffDays(range.from, range.to) + 1 }, (_, i) =>
          addDays(range.from, i),
        )
      : [];
  function calendar(h: Habit) {
    const logs = new Map(
      history?.completions
        .filter((c) => c.habitId === h.id)
        .map((c) => [c.date, c]),
    );
    const padding = dates.length
      ? diffDays(weekStartOf(dates[0]!), dates[0]!)
      : 0;
    return (
      <div
        className={`habit-days ${period === "week" ? "habit-days-week" : ""}`}
        aria-label={t("Habit history")}
      >
        {Array.from({ length: 7 }, (_, i) => (
          <span key={`weekday-${i}`} className="habit-weekday" aria-hidden>
            {new Date(
              `${addDays("2026-11-23", i)}T12:00:00Z`,
            ).toLocaleDateString(localeTag, { weekday: "narrow" })}
          </span>
        ))}
        {Array.from({ length: padding }, (_, i) => (
          <span key={`padding-${i}`} aria-hidden />
        ))}
        {dates.map((date) => {
          const done = logs.get(date);
          const scheduled =
            isHabitDueOn(h.frequencyRule, date) &&
            date >= h.createdAt.slice(0, 10);
          const status = done
            ? done.isMinimum
              ? "Minimum version"
              : "Completed"
            : date > today
              ? "Upcoming"
              : scheduled
                ? "Not completed"
                : "Rest day";
          const label = `${new Date(`${date}T12:00:00Z`).toLocaleDateString(localeTag, { day: "numeric", month: "short", weekday: "short" })}: ${t(status)}`;
          return (
            <span
              key={date}
              className={`habit-day ${done ? "is-done" : ""} ${done?.isMinimum ? "is-minimum" : ""} ${!scheduled ? "is-rest" : ""} ${date > today ? "is-future" : ""}`}
              title={label}
              aria-label={label}
            >
              {done ? <Check size={12} aria-hidden /> : Number(date.slice(-2))}
            </span>
          );
        })}
      </div>
    );
  }
  function checkButton(h: Habit) {
    const item = state?.queue.find((q) => q.kind === "habit" && q.id === h.id);
    const label = item?.done
      ? "Undo today's check-in"
      : h.trackingType === "binary"
        ? "Check in today"
        : "Log progress";
    return (
      <button
        type="button"
        disabled={busy || loading || !item || h.isArchived}
        className={`habit-check ${item?.done ? "is-done" : ""}`}
        aria-label={`${t(label)}: ${h.title}`}
        aria-pressed={!!item?.done}
        title={t(!item ? "Not scheduled today" : label)}
        onClick={() => void check(h)}
      >
        {item?.done ? (
          <Check size={20} />
        ) : h.trackingType === "binary" ? (
          <span className="habit-check-empty" />
        ) : (
          <Plus size={20} />
        )}
      </button>
    );
  }
  if (editing) return null;
  if (habit) {
    const item = state?.queue.find(
      (q) => q.kind === "habit" && q.id === habit.id,
    );
    const running =
      focus.timer?.target?.kind === "habit" &&
      focus.timer.target.id === habit.id;
    return (
      <section className="habit-detail flex flex-col gap-4">
        <button className="btn btn-ghost self-start" onClick={back}>
          <ArrowLeft size={18} />
          {t("Back to habits")}
        </button>
        <div className="card flex flex-col gap-4 p-4">
          <div className="flex items-center gap-3">
            <ItemIcon icon={habit.icon} />
            <h2
              ref={detailHeading}
              tabIndex={-1}
              className="min-w-0 flex-1 break-words font-semibold"
            >
              {habit.title}
            </h2>
            {checkButton(habit)}
          </div>
          <TraitChips traits={habit.traits} showNames />
          <p className="meta flex items-center gap-2">
            <Flame size={16} />
            {habit.currentHabitStreak} {t("day streak")} · {t(habit.timeBucket)}
          </p>
          {habit.notes && (
            <p className="whitespace-pre-wrap break-words text-sm text-zinc-300">
              {habit.notes}
            </p>
          )}
          {habit.trackingType !== "binary" && !habit.isArchived && (
            <div className="flex flex-col gap-2">
              <span className="meta">
                {t("Today's progress")}: {item?.progressValue ?? 0}/
                {habit.targetValue}{" "}
                {habit.trackingType === "duration" ? t("min") : t("times")}
              </span>
              <label className="journey-field">
                {t("Amount to log")}
                <input
                  className="input"
                  type="number"
                  min={1}
                  max={100000}
                  value={progressInput}
                  onChange={(e) => setProgressInput(Number(e.target.value))}
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  className="btn btn-ghost"
                  disabled={
                    busy ||
                    loading ||
                    !item ||
                    item.progressValue <= 0 ||
                    !Number.isInteger(progressInput) ||
                    progressInput <= 0
                  }
                  onClick={() =>
                    void action(() =>
                      api(`/api/habits/${habit.id}/progress`, {
                        body: { delta: -progressInput },
                      }),
                    )
                  }
                >
                  <Minus size={16} />
                  {t("Remove progress")}
                </button>
                <button
                  className="btn btn-primary"
                  disabled={
                    busy ||
                    loading ||
                    !item ||
                    item.done ||
                    !Number.isInteger(progressInput) ||
                    progressInput <= 0 ||
                    progressInput > 100000
                  }
                  onClick={() =>
                    void action(() =>
                      api(`/api/habits/${habit.id}/progress`, {
                        body: { delta: progressInput },
                      }),
                    )
                  }
                >
                  <Plus size={16} />
                  {t("Log progress")}
                </button>
              </div>
            </div>
          )}
          {!item && !habit.isArchived && (
            <p className="meta">{t("Not scheduled today")}</p>
          )}
          {!!habit.minimumValue && item && !item.done && !habit.isArchived && (
            <button
              className="btn btn-ghost self-start"
              disabled={busy || loading}
              onClick={() =>
                void action(() =>
                  api("/api/completions", {
                    body: {
                      entityType: "habit",
                      entityId: habit.id,
                      isMinimum: true,
                      idempotencyKey: newKey(),
                    },
                  }),
                )
              }
            >
              {t("Minimum version")} · {habit.minimumValue}
              {habit.trackingType === "duration" ? ` ${t("min")}` : ""}
            </button>
          )}
          <div className="flex flex-wrap gap-2">
            {!habit.isArchived && (
              <button
                className="btn btn-primary"
                disabled={busy}
                onClick={() =>
                  running
                    ? focus.setSheetOpen(true)
                    : focus.start(
                        { kind: "habit", id: habit.id, title: habit.title },
                        habit.pomodoroMinutes,
                      )
                }
              >
                <Play size={16} />
                {t(running ? "Open timer" : "Start focus")}
              </button>
            )}
            <button
              className="btn btn-ghost"
              disabled={busy}
              onClick={() => onEdit(habit)}
            >
              <Pencil size={16} />
              {t("Edit habit")}
            </button>
            <button
              className="btn btn-ghost"
              disabled={busy}
              onClick={() =>
                void action(async () => {
                  await onArchive(habit, !habit.isArchived);
                  setSelected(null);
                })
              }
            >
              {habit.isArchived ? (
                <ArchiveRestore size={16} />
              ) : (
                <Archive size={16} />
              )}
              {t(habit.isArchived ? "Restore" : "Archive")}
            </button>
            <button
              className="btn btn-ghost text-red-400"
              disabled={busy}
              onClick={() =>
                void action(async () => {
                  await onRemove(habit);
                })
              }
            >
              <Trash2 size={16} />
              {t("Delete")}
            </button>
          </div>
        </div>
        <div className="card p-4">
          <h3 className="mb-3 font-semibold">{t("Habit history")}</h3>
          {loading ? (
            <p role="status">{t("Loading…")}</p>
          ) : error ? (
            <p role="alert">{error}</p>
          ) : (
            calendar(habit)
          )}
        </div>
      </section>
    );
  }
  const visible = (habits ?? []).filter(
    (h) =>
      h.isArchived === archived &&
      (!rangeTo || h.createdAt.slice(0, 10) <= rangeTo),
  );
  return (
    <section className="flex min-w-0 flex-col gap-4">
      <div className="card habit-filters p-3">
        <Segmented
          label={t("Period")}
          value={period}
          options={[
            { value: "week", label: "Weekly" },
            { value: "month", label: "Monthly" },
            { value: "custom", label: "Custom period" },
          ]}
          onChange={setPeriod}
        />
        <div className="habit-filter-dates">
          {period === "month" && (
            <label className="journey-field">
              {t("Month")}
              <input
                className="input"
                type="month"
                value={anchor.slice(0, 7)}
                onInput={(e) =>
                  setAnchor(
                    e.currentTarget.value ? `${e.currentTarget.value}-01` : "",
                  )
                }
              />
            </label>
          )}
          {period === "week" && (
            <label className="journey-field">
              {t("Week containing")}
              <input
                className="input"
                type="date"
                value={anchor}
                onInput={(e) => setAnchor(e.currentTarget.value)}
              />
            </label>
          )}
          {period === "custom" && (
            <>
              <label className="journey-field">
                {t("From")}
                <input
                  className="input"
                  type="date"
                  value={from}
                  max={to}
                  onInput={(e) => setFrom(e.currentTarget.value)}
                />
              </label>
              <label className="journey-field">
                {t("To")}
                <input
                  className="input"
                  type="date"
                  value={to}
                  min={from}
                  onInput={(e) => setTo(e.currentTarget.value)}
                />
              </label>
            </>
          )}
        </div>
        <Segmented
          label={t("Layout")}
          value={layout}
          options={[
            { value: "card", label: "Cards" },
            { value: "grid", label: "Grid" },
          ]}
          onChange={setLayout}
        />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={archived}
            onChange={(e) => setArchived(e.target.checked)}
          />
          {t("Archived habits")}
        </label>
      </div>
      {!valid && anchor && (
        <p className="meta" role="alert">
          {t("Choose a valid period of up to 366 days")}
        </p>
      )}
      {error && (
        <div role="alert" className="card p-3">
          {error}
          <button
            className="btn btn-ghost"
            onClick={() => setRevision((r) => r + 1)}
          >
            {t("Retry")}
          </button>
        </div>
      )}
      {loading || habits === null ? (
        <p role="status" className="meta">
          {t("Loading…")}
        </p>
      ) : (
        valid &&
        !error && (
          <>
            <p className="meta">
              {t("Tap a habit for details. Check-ins apply to today.")}
            </p>
            {!visible.length && (
              <div className="card p-5 text-sm">
                {t("No habits in this period")}
              </div>
            )}
            <ul className={`habit-library habit-library-${layout}`}>
              {visible.map((h) => (
                <li
                  key={h.id}
                  className="card habit-tile"
                  onClick={(e) => {
                    if ((e.target as HTMLElement).closest("button")) return;
                    trigger.current = e.currentTarget.querySelector("button");
                    setSelected(h.id);
                    setProgressInput(h.trackingType === "duration" ? 5 : 1);
                  }}
                >
                  <div className="habit-tile-heading">
                    <button
                      type="button"
                      className="habit-open"
                      onClick={(e) => {
                        trigger.current = e.currentTarget;
                        setSelected(h.id);
                        setProgressInput(h.trackingType === "duration" ? 5 : 1);
                      }}
                      aria-label={`${t("Habit details")}: ${h.title}`}
                    >
                      <ItemIcon icon={h.icon} />
                      <span className="min-w-0 break-words text-left font-medium">
                        {h.title}
                      </span>
                    </button>
                    {checkButton(h)}
                  </div>
                  <TraitChips traits={h.traits} showNames />
                  <p className="meta flex items-center gap-1">
                    <Flame size={14} />
                    {h.currentHabitStreak} {t("day streak")}{" "}
                    <span className="ml-auto">
                      {history?.completions.filter((c) => c.habitId === h.id)
                        .length ?? 0}{" "}
                      {t("check-ins")}
                    </span>
                  </p>
                  {calendar(h)}
                </li>
              ))}
            </ul>
            <p className="meta">
              ✓ {t("Completed")} ·{" "}
              {t("Rest days are dimmed. Future dates are outlined.")}
            </p>
          </>
        )
      )}
    </section>
  );
}
