"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { addDays, isHabitDueOn } from "@habit-fire/core";
import { useToast } from "@/components/Toasts";
import { FOCUS_LOGGED_EVENT } from "@/components/focus/FocusProvider";
import { api, type Habit } from "@/lib/api";
import { usePeek } from "@/lib/usePeek";
import { useDataChanged } from "@/lib/dataEvents";
import { changeProgress, setHabitDay, tickHabit, type DayChange } from "@/lib/habitActions";
import { useRewardFeedback } from "@/components/celebrate/useRewardFeedback";
import { useI18n } from "@/lib/i18n";

interface History {
  today: string;
  from: string;
  done: Record<string, string[]>;
  /** Counter value / pomodoros done per habit and day (days with 0 left out). */
  values?: Record<string, Record<string, number>>;
}

/** History the Habits tab loads (this year and last); also warmed into the cache when the app opens. */
export const HABITS_PAGE_DAYS = 800;

/** Habits plus the days each was done, and a check toggle that completes or undoes today. */
export function useHabits(historyDays = 120) {
  const [habits, setHabits] = useState<Habit[] | null>(null);
  const [history, setHistory] = useState<History | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const toast = useToast();
  const announce = useRewardFeedback();
  const { m, fmt } = useI18n();

  const load = useCallback(async () => {
    const [h, hist] = await Promise.all([
      api<{ habits: Habit[] }>("/api/habits?archived=1"),
      api<History>(`/api/habits/history?days=${historyDays}`),
    ]);
    setHabits(h.habits);
    setHistory(hist);
  }, [historyDays]);

  // Last visit's habits and history paint first; load() replaces them a moment later.
  usePeek<{ habits: Habit[] }>("/api/habits?archived=1", (r) => setHabits((cur) => cur ?? r.habits));
  usePeek<History>(`/api/habits/history?days=${historyDays}`, (r) => setHistory((cur) => cur ?? r));

  useEffect(() => {
    load().catch((e: Error) => toast("error", e.message));
  }, [load, toast]);

  useDataChanged(() => void load().catch(() => {}));

  // A full pomodoro on a pomodoro habit counts toward it; refresh so streaks and progress stay current.
  useEffect(() => {
    const onLogged = () => void load().catch(() => {});
    window.addEventListener(FOCUS_LOGGED_EVENT, onLogged);
    return () => window.removeEventListener(FOCUS_LOGGED_EVENT, onLogged);
  }, [load]);

  const doneSets = useMemo(() => {
    const out = new Map<string, Set<string>>();
    for (const [id, dates] of Object.entries(history?.done ?? {})) out.set(id, new Set(dates));
    return out;
  }, [history]);
  const doneOf = useCallback((id: string) => doneSets.get(id) ?? new Set<string>(), [doneSets]);
  const doneToday = useCallback((id: string) => !!history && doneOf(id).has(history.today), [history, doneOf]);

  /**
   * Current streak from the history: due days done in a row, ending today if it is done,
   * otherwise yesterday (today still counts as open). Days the habit isn't scheduled are skipped.
   */
  const streakOf = useCallback(
    (h: Habit) => {
      if (!history) return h.currentHabitStreak;
      const done = doneOf(h.id);
      let d = done.has(history.today) ? history.today : addDays(history.today, -1);
      let n = 0;
      while (d >= history.from) {
        if (done.has(d)) n++;
        else if (isHabitDueOn(h.frequencyRule, d)) break;
        d = addDays(d, -1);
      }
      return n;
    },
    [history, doneOf],
  );

  /** The tick: completes or undoes today (a counter / pomodoro tick fills the value to its target). */
  const toggle = useCallback(
    async (h: Habit) => {
      if (busy || !history) return;
      setBusy(h.id);
      try {
        const res = await tickHabit(h, doneToday(h.id), h.todayValue ?? 0);
        if (res?.xpAwarded) toast("info", m.habits.checkedXp(h.title, res.xpAwarded));
        announce(res);
        await load();
      } catch (err) {
        toast("error", (err as Error).message);
      } finally {
        setBusy(null);
      }
    },
    [busy, history, doneToday, load, toast, m, announce],
  );

  /** Steps (delta) or sets (value) today's counter value / pomodoros done. */
  const change = useCallback(
    async (h: Habit, c: { delta: number } | { value: number }) => {
      if (busy) return;
      setBusy(h.id);
      try {
        const res = await changeProgress(h, c);
        if (res.completion?.xpAwarded) toast("info", m.habits.checkedXp(h.title, res.completion.xpAwarded));
        announce(res.completion);
        await load();
      } catch (err) {
        toast("error", (err as Error).message);
      } finally {
        setBusy(null);
      }
    },
    [busy, load, toast, m, announce],
  );

  const valueOf = useCallback((h: Habit) => h.todayValue ?? 0, []);
  /** The counter value / pomodoros done on any loaded day. */
  const valueOn = useCallback(
    (h: Habit, date: string) => (history && date === history.today ? (h.todayValue ?? 0) : (history?.values?.[h.id]?.[date] ?? 0)),
    [history],
  );

  /** Edits one day, today or earlier: done (binary) or the day's value (counter / pomodoro). */
  const setDay = useCallback(
    async (h: Habit, date: string, c: DayChange) => {
      if (busy) return;
      setBusy(h.id);
      try {
        const res = await setHabitDay(h, date, c);
        toast("info", res.xp > 0 ? m.habits.checkedXp(h.title, res.xp) : m.habits.dayChanged(fmt.dayMonth(date)));
        await load();
      } catch (err) {
        toast("error", (err as Error).message);
      } finally {
        setBusy(null);
      }
    },
    [busy, load, toast, m, fmt],
  );

  return { habits, history, today: history?.today ?? "", load, doneOf, doneToday, streakOf, toggle, change, valueOf, valueOn, setDay, busy, setHabits };
}
