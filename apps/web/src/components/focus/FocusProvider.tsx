"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { COUNT_UP_MAX_SEC, DEFAULT_BREAK_MINUTES, DEFAULT_LONG_BREAK_MINUTES, breakMinutesAfter, countUpBreakMinutes } from "@habit-fire/core";
import { api, type FocusLogResult, type FocusSummary, type Task } from "@/lib/api";
import { usePeek } from "@/lib/usePeek";
import { useToast } from "@/components/Toasts";
import { FocusDock } from "./FocusDock";
import { getFocusPrefs, setFocusPrefs, startWorkerClock, useFocusPrefs } from "@/lib/focusPrefs";
import { FocusMusicAuto } from "./FocusMusic";
import { useT } from "@/lib/i18n";
import type { Messages } from "@habit-fire/core";

export type FocusTarget = { kind: "task" | "habit"; id: string; title: string } | null;
export type FocusPhase = "focus" | "short" | "long";

export interface TimerState {
  target: FocusTarget;
  phase: FocusPhase;
  /** Length of the current block in seconds. */
  plannedSec: number;
  /** Focus length to return to after a break. */
  focusSec: number;
  /** Wall-clock end while running; null while paused. */
  endsAt: number | null;
  /** Seconds left while paused. */
  remainingSec: number;
  /** When the current block first started (ms); 0 until it has run. */
  startedAt: number;
  /** Pomodoros finished in this run (drives the long break). */
  cycle: number;
  /**
   * Count-up (Reverse Pomodoro): the focus block runs open-ended up to COUNT_UP_MAX_SEC (plannedSec)
   * and shows the time spent; focusSec is then the length that counts as one pomodoro.
   */
  countUp?: boolean;
}

interface FocusApi {
  timer: TimerState | null;
  /** Seconds left in the block; during a count-up focus block, the seconds spent so far (the clock to show). */
  remaining: number;
  /** Seconds spent in the current block. */
  elapsed: number;
  /** How full the ring is, 0..1 (counts down; a count-up block fills once per pomodoro length). */
  progress: number;
  /** The timer counts up (Reverse Pomodoro) instead of down. */
  countUp: boolean;
  /** Switches between count-down and count-up; a timer that has not started yet follows. */
  setCountUp: (on: boolean) => void;
  running: boolean;
  summary: FocusSummary | null;
  sheetOpen: boolean;
  setSheetOpen: (open: boolean) => void;
  start: (target: FocusTarget, minutes?: number) => void;
  /** Opens the timer ready to start (not running), so the user can pick what to focus on first. */
  prepare: (target?: FocusTarget, minutes?: number) => void;
  /** Changes what a timer that has not started yet is for (and its length, when given). */
  setTarget: (target: FocusTarget, minutes?: number) => void;
  /** Full-screen focus view (the screen is kept awake while it is on). */
  fullscreen: boolean;
  setFullscreen: (on: boolean) => void;
  pause: () => void;
  resume: () => void;
  /** Ends the block; a focus block that ran at least a minute is logged as partial focus time. */
  stop: () => void;
  /** Ends the current block early and moves on (focus → break, break → ready). */
  skip: () => void;
  setMinutes: (minutes: number) => void;
  /** Break after each pomodoro, in minutes (the user's setting, default 5). */
  breakMinutes: number;
  /** Saves a new break length; a short break that is on now stretches or shrinks to match. */
  setBreakMinutes: (minutes: number) => void;
  /** Long break after every 4th pomodoro, in minutes (default 20). */
  longBreakMinutes: number;
  setLongBreakMinutes: (minutes: number) => void;
}

const FocusContext = createContext<FocusApi | null>(null);
const STORAGE_KEY = "hf.focus.v1";
const LOGGED_KEY = "hf.focus.logged";
const FIRED_KEY = "hf.reminders.fired";

/** Event fired on window after a focus block is logged so pages can refresh counts. */
export const FOCUS_LOGGED_EVENT = "habitfire:focus-logged";

export function useFocus(): FocusApi {
  const ctx = useContext(FocusContext);
  if (!ctx) throw new Error("useFocus must be used inside <FocusProvider>");
  return ctx;
}

function readStorage<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode: the timer still works for this tab */
  }
}

/** Short two-note chime; no audio files needed. */
function chime() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [880, 1320].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      osc.type = "sine";
      const t = ctx.currentTime + i * 0.22;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.55);
    });
    setTimeout(() => void ctx.close(), 1200);
  } catch {
    /* audio blocked */
  }
}

/**
 * System notification when the app is not in front: the tab is hidden or, with background mode on,
 * another window has focus. Phones only show notifications through the service worker.
 */
function notify(title: string, body: string) {
  navigator.vibrate?.([120, 60, 120]);
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  const away = document.visibilityState !== "visible" || (getFocusPrefs().background && !document.hasFocus());
  if (!away) return;
  const opts = { body, icon: `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/icon.svg`, tag: "habitfire-focus" };
  try {
    new Notification(title, opts);
  } catch {
    void navigator.serviceWorker?.getRegistration().then((reg) => reg?.showNotification(title, opts)).catch(() => {});
  }
}

const remainingOf = (t: TimerState, now: number) => (t.endsAt ? Math.max(0, Math.ceil((t.endsAt - now) / 1000)) : t.remainingSec);
const elapsedOf = (t: TimerState, now: number) => Math.max(0, t.plannedSec - remainingOf(t, now));
const isCountingUp = (t: TimerState | null) => !!t?.countUp && t.phase === "focus";

/** A fresh focus block, ready to start: counts down `minutes`, or counts up with `minutes` as one pomodoro. */
function readyBlock(target: FocusTarget, minutes: number, countUp: boolean, cycle = 0): TimerState {
  const sec = Math.round(minutes * 60);
  const planned = countUp ? COUNT_UP_MAX_SEC : sec;
  return { target, phase: "focus", plannedSec: planned, focusSec: sec, endsAt: null, remainingSec: planned, startedAt: 0, cycle, countUp: countUp || undefined };
}

export function FocusProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const signedOut = pathname.startsWith("/login");
  const toast = useToast();
  const m = useT();
  // Timer callbacks outlive renders; read the current language through a ref.
  const mRef = useRef(m);
  mRef.current = m;
  const [timer, setTimer] = useState<TimerState | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [summary, setSummary] = useState<FocusSummary | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const finishing = useRef(false);
  const [chosenBreak, setChosenBreak] = useState<number | null>(null);
  const breakMinutes = chosenBreak ?? summary?.breakMinutes ?? DEFAULT_BREAK_MINUTES;
  const breakRef = useRef(breakMinutes);
  breakRef.current = breakMinutes;
  const [chosenLong, setChosenLong] = useState<number | null>(null);
  const longBreakMinutes = chosenLong ?? summary?.longBreakMinutes ?? DEFAULT_LONG_BREAK_MINUTES;
  const longRef = useRef(longBreakMinutes);
  longRef.current = longBreakMinutes;
  const [fullscreen, setFullscreen] = useState(false);

  // Restore a timer that was running before a reload or in another visit.
  useEffect(() => {
    const saved = readStorage<TimerState>(STORAGE_KEY);
    if (saved) setTimer(saved);
  }, []);

  useEffect(() => {
    writeStorage(STORAGE_KEY, timer);
  }, [timer]);

  const refreshSummary = useCallback(() => {
    if (signedOut) return;
    api<FocusSummary>("/api/focus")
      .then(setSummary)
      .catch(() => {});
  }, [signedOut]);

  usePeek<FocusSummary>(signedOut ? null : "/api/focus", setSummary);
  useEffect(refreshSummary, [refreshSummary]);

  const running = !!timer?.endsAt;
  const prefs = useFocusPrefs();
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [running]);
  // Background mode: a worker clock keeps ticking (and ends the block on time) in a hidden tab,
  // where the page's own timers are slowed to about once a minute.
  const endsAt = timer?.endsAt ?? null;
  useEffect(() => {
    if (!endsAt || !prefs.background) return;
    return startWorkerClock(endsAt, () => setNow(Date.now()));
  }, [endsAt, prefs.background]);

  const logFocus = useCallback(
    async (t: TimerState, durationSec: number, completed: boolean) => {
      // Two tabs can both see the same block end; log it once.
      const key = `${t.startedAt}`;
      if (readStorage<string>(LOGGED_KEY) === key) return;
      writeStorage(LOGGED_KEY, key);
      try {
        const res = await api<FocusLogResult>("/api/focus", {
          body: {
            entityType: t.target?.kind,
            entityId: t.target?.id,
            // A count-up block has no set length: what was planned is what ran.
            plannedSec: t.countUp ? Math.max(60, Math.round(durationSec)) : t.plannedSec,
            durationSec: Math.max(1, Math.round(durationSec)),
            completed,
            startedAt: new Date(t.startedAt).toISOString(),
            mode: t.countUp ? "countup" : "pomodoro",
          },
        });
        if (res.progress?.completion) {
          toast("xp", mRef.current.focus.habitComplete(t.target?.title ?? mRef.current.focus.habitFallback, res.progress.completion.xpAwarded));
        }
        window.dispatchEvent(new CustomEvent(FOCUS_LOGGED_EVENT, { detail: res }));
        refreshSummary();
      } catch (err) {
        toast("error", mRef.current.focus.couldNotSave((err as Error).message));
      }
    },
    [refreshSummary, toast],
  );

  const finishBlock = useCallback(
    async (t: TimerState) => {
      chime();
      if (t.phase === "focus") {
        await logFocus(t, t.plannedSec, true);
        const cycle = t.cycle + 1;
        // Count-up reached its limit: the break is earned from the time spent, as with skip.
        const { long, minutes } = t.countUp ? countUpBreakMinutes(t.plannedSec, longRef.current) : breakMinutesAfter(cycle, breakRef.current, longRef.current);
        const breakSec = minutes * 60;
        const mm = mRef.current;
        notify(mm.focus.pomodoroDone, long ? mm.focus.longBreak : mm.focus.shortBreak);
        toast("quest", mm.focus.pomodoroDoneToast(t.target?.title ?? ""));
        const at = Date.now();
        setTimer({ ...t, phase: long ? "long" : "short", plannedSec: breakSec, endsAt: at + breakSec * 1000, remainingSec: breakSec, startedAt: at, cycle });
      } else {
        notify(mRef.current.focus.breakOver, mRef.current.focus.breakOverBody);
        toast("info", mRef.current.focus.breakOverToast);
        const planned = t.countUp ? COUNT_UP_MAX_SEC : t.focusSec;
        setTimer({
          ...t,
          phase: "focus",
          plannedSec: planned,
          endsAt: null,
          remainingSec: planned,
          startedAt: 0,
        });
      }
    },
    [logFocus, toast],
  );

  // Watch for the end of the running block (also catches blocks that ended while the tab was closed).
  useEffect(() => {
    if (!timer?.endsAt || finishing.current) return;
    if (now < timer.endsAt && Date.now() < timer.endsAt) return;
    finishing.current = true;
    void finishBlock(timer).finally(() => {
      finishing.current = false;
    });
  }, [now, timer, finishBlock]);

  const start = useCallback((target: FocusTarget, minutes = getFocusPrefs().focusMinutes) => {
    if (typeof Notification !== "undefined" && Notification.permission === "default") void Notification.requestPermission();
    const at = Date.now();
    const block = readyBlock(target, minutes, getFocusPrefs().countUp);
    setTimer({ ...block, endsAt: at + block.plannedSec * 1000, startedAt: at });
    setNow(at);
    setSheetOpen(true);
  }, []);

  const prepare = useCallback((target: FocusTarget = null, minutes = getFocusPrefs().focusMinutes) => {
    setTimer((t) => {
      if (t) return t; // a timer is already on: just show it
      return readyBlock(target, minutes, getFocusPrefs().countUp);
    });
    setSheetOpen(true);
  }, []);

  const setTarget = useCallback((target: FocusTarget, minutes?: number) => {
    setTimer((t) => {
      if (!t || t.phase !== "focus" || t.startedAt) return t;
      if (!minutes) return { ...t, target };
      return { ...readyBlock(target, minutes, !!t.countUp, t.cycle) };
    });
  }, []);

  const pause = useCallback(() => {
    setTimer((t) => (t && t.endsAt ? { ...t, endsAt: null, remainingSec: remainingOf(t, Date.now()) } : t));
  }, []);

  const resume = useCallback(() => {
    const at = Date.now();
    setNow(at);
    if (typeof Notification !== "undefined" && Notification.permission === "default") void Notification.requestPermission();
    setTimer((t) => (t && !t.endsAt ? { ...t, endsAt: at + t.remainingSec * 1000, startedAt: t.startedAt || at } : t));
  }, []);

  const stop = useCallback(() => {
    setTimer((t) => {
      if (t && t.phase === "focus" && t.startedAt) {
        const ran = elapsedOf(t, Date.now());
        // A count-up block that reached the pomodoro length counts as one.
        if (ran >= 60) void logFocus(t, ran, !!t.countUp && ran >= t.focusSec);
      }
      return null;
    });
    setSheetOpen(false);
    setFullscreen(false);
  }, [logFocus]);

  const skip = useCallback(() => {
    setTimer((t) => {
      if (!t) return t;
      if (t.phase === "focus") {
        const ran = t.startedAt ? elapsedOf(t, Date.now()) : 0;
        const full = !!t.countUp && ran >= t.focusSec;
        if (ran >= 60) void logFocus(t, ran, full);
        // Count-up: "skip" is how you take the break you earned (a fifth of the time focused).
        const earned = t.countUp && ran >= 60 ? countUpBreakMinutes(ran, longRef.current) : null;
        const breakSec = (earned?.minutes ?? breakRef.current) * 60;
        const at = Date.now();
        return {
          ...t,
          phase: earned?.long ? "long" : "short",
          plannedSec: breakSec,
          endsAt: at + breakSec * 1000,
          remainingSec: breakSec,
          startedAt: at,
          cycle: full ? t.cycle + 1 : t.cycle,
        };
      }
      const planned = t.countUp ? COUNT_UP_MAX_SEC : t.focusSec;
      return { ...t, phase: "focus", plannedSec: planned, endsAt: null, remainingSec: planned, startedAt: 0 };
    });
  }, [logFocus]);

  const setMinutes = useCallback((minutes: number) => {
    const sec = minutes * 60;
    setTimer((t) => {
      if (!t || t.endsAt || t.phase !== "focus" || t.startedAt) return t;
      return t.countUp ? { ...t, focusSec: sec } : { ...t, plannedSec: sec, focusSec: sec, remainingSec: sec };
    });
  }, []);

  const setCountUp = useCallback((on: boolean) => {
    setFocusPrefs({ countUp: on });
    setTimer((t) => {
      if (!t || t.phase !== "focus" || t.startedAt || !!t.countUp === on) return t;
      return readyBlock(t.target, t.focusSec / 60, on, t.cycle);
    });
  }, []);

  // Count-up: a soft chime each time the block passes another pomodoro length, so you know a break is earned.
  const passed = timer && isCountingUp(timer) && timer.startedAt ? Math.floor(elapsedOf(timer, now) / Math.max(60, timer.focusSec)) : 0;
  const passedRef = useRef({ key: 0, n: 0 });
  useEffect(() => {
    if (!timer?.startedAt || !isCountingUp(timer)) return;
    const ref = passedRef.current;
    if (ref.key !== timer.startedAt) {
      passedRef.current = { key: timer.startedAt, n: passed };
      return;
    }
    if (passed > ref.n) {
      ref.n = passed;
      chime();
      notify(mRef.current.countUp.reached, mRef.current.countUp.reachedBody(Math.round((passed * timer.focusSec) / 60)));
    }
  }, [passed, timer]);

  const setBreakMinutes = useCallback(
    (minutes: number) => {
      const sec = minutes * 60;
      setChosenBreak(minutes);
      setTimer((t) => {
        if (!t || t.phase !== "short") return t;
        const at = Date.now();
        const elapsed = t.plannedSec - remainingOf(t, at);
        const left = Math.max(0, sec - elapsed);
        return { ...t, plannedSec: sec, remainingSec: left, endsAt: t.endsAt ? at + left * 1000 : null };
      });
      api("/api/settings", { method: "PATCH", body: { breakMinutes: minutes } }).catch((err: Error) =>
        toast("error", mRef.current.focus.couldNotSave(err.message)),
      );
    },
    [toast],
  );

  const setLongBreakMinutes = useCallback(
    (minutes: number) => {
      const sec = minutes * 60;
      setChosenLong(minutes);
      setTimer((t) => {
        if (!t || t.phase !== "long") return t;
        const at = Date.now();
        const elapsed = t.plannedSec - remainingOf(t, at);
        const left = Math.max(0, sec - elapsed);
        return { ...t, plannedSec: sec, remainingSec: left, endsAt: t.endsAt ? at + left * 1000 : null };
      });
      api("/api/settings", { method: "PATCH", body: { longBreakMinutes: minutes } }).catch((err: Error) =>
        toast("error", mRef.current.focus.couldNotSave(err.message)),
      );
    },
    [toast],
  );

  useTaskReminders(signedOut, toast, mRef);

  const value = useMemo<FocusApi>(
    () => ({
      timer,
      remaining: timer ? (isCountingUp(timer) ? elapsedOf(timer, now) : remainingOf(timer, now)) : 0,
      elapsed: timer ? elapsedOf(timer, now) : 0,
      progress: !timer
        ? 1
        : isCountingUp(timer)
          ? timer.startedAt
            ? (elapsedOf(timer, now) % Math.max(60, timer.focusSec)) / Math.max(60, timer.focusSec)
            : 0
          : timer.plannedSec
            ? remainingOf(timer, now) / timer.plannedSec
            : 0,
      countUp: timer ? !!timer.countUp : prefs.countUp,
      setCountUp,
      running,
      summary,
      sheetOpen,
      setSheetOpen,
      start,
      prepare,
      setTarget,
      fullscreen,
      setFullscreen,
      pause,
      resume,
      stop,
      skip,
      setMinutes,
      breakMinutes,
      setBreakMinutes,
      longBreakMinutes,
      setLongBreakMinutes,
    }),
    [
      timer,
      now,
      prefs.countUp,
      setCountUp,
      running,
      summary,
      sheetOpen,
      start,
      prepare,
      setTarget,
      fullscreen,
      pause,
      resume,
      stop,
      skip,
      setMinutes,
      breakMinutes,
      setBreakMinutes,
      longBreakMinutes,
      setLongBreakMinutes,
    ],
  );

  return (
    <FocusContext.Provider value={value}>
      {children}
      {!signedOut && <FocusDock />}
      {!signedOut && <FocusMusicAuto />}
    </FocusContext.Provider>
  );
}

/**
 * While the app is open, pops a notification + toast when a task's reminder time comes.
 * Checks open tasks every few minutes; each reminder fires once per browser.
 */
function useTaskReminders(signedOut: boolean, toast: (kind: "info", text: string) => void, mRef: { current: Messages }) {
  useEffect(() => {
    if (signedOut) return;
    let timers: ReturnType<typeof setTimeout>[] = [];
    const WINDOW_MS = 6 * 60 * 1000;

    const check = async () => {
      timers.forEach(clearTimeout);
      timers = [];
      const res = await api<{ tasks: Task[] }>("/api/tasks?status=inbox,today,scheduled").catch(() => null);
      if (!res) return;
      const fired = new Set(readStorage<string[]>(FIRED_KEY) ?? []);
      const nowMs = Date.now();
      for (const t of res.tasks) {
        if (!t.reminderAt) continue;
        const key = `${t.id}@${t.reminderAt}`;
        const at = new Date(t.reminderAt).getTime();
        if (fired.has(key) || at > nowMs + WINDOW_MS || at < nowMs - WINDOW_MS) continue;
        timers.push(
          setTimeout(
            () => {
              const seen = new Set(readStorage<string[]>(FIRED_KEY) ?? []);
              if (seen.has(key)) return;
              seen.add(key);
              writeStorage(FIRED_KEY, [...seen].slice(-200));
              chime();
              notify(mRef.current.focus.taskReminder, t.title);
              toast("info", `⏰ ${t.title}`);
            },
            Math.max(0, at - nowMs),
          ),
        );
      }
    };

    void check();
    const id = setInterval(check, 5 * 60 * 1000);
    return () => {
      clearInterval(id);
      timers.forEach(clearTimeout);
    };
  }, [signedOut, toast]);
}
