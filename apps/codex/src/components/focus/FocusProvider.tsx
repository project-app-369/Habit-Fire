"use client";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import {
  LONG_BREAK_EVERY,
  LONG_BREAK_MINUTES,
  SHORT_BREAK_MINUTES,
} from "@habit-fire/core";
import {
  api,
  type FocusLogResult,
  type FocusSummary,
  type Task,
} from "@/lib/api";
import { useToast } from "@/components/Toasts";
import { FocusDock } from "./FocusDock";
export type FocusTarget = {
  kind: "task" | "habit";
  id: string;
  title: string;
} | null;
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
}
interface FocusApi {
  timer: TimerState | null;
  remaining: number;
  running: boolean;
  summary: FocusSummary | null;
  sheetOpen: boolean;
  setSheetOpen: (open: boolean) => void;
  start: (target: FocusTarget, minutes?: number) => void;
  pause: () => void;
  resume: () => void;
  /** Ends the block; a focus block that ran at least a minute is logged as partial focus time. */
  stop: () => void;
  /** Ends the current block early and moves on (focus → break, break → ready). */
  skip: () => void;
  setMinutes: (minutes: number) => void;
}
const FocusContext = createContext<FocusApi | null>(null);
const STORAGE_KEY = "ascend.focus.v1";
const LOGGED_KEY = "ascend.focus.logged";
const FIRED_KEY = "ascend.reminders.fired";
/** Event fired on window after a focus block is logged so pages can refresh counts. */
export const FOCUS_LOGGED_EVENT = "ascend:focus-logged";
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
    const Ctx =
      window.AudioContext ??
      (
        window as unknown as {
          webkitAudioContext: typeof AudioContext;
        }
      ).webkitAudioContext;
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
function notify(title: string, body: string) {
  navigator.vibrate?.([120, 60, 120]);
  if (
    typeof Notification !== "undefined" &&
    Notification.permission === "granted" &&
    document.visibilityState !== "visible"
  ) {
    try {
      new Notification(title, {
        body,
        icon: "/icon.svg",
        tag: "habitfire-focus",
      });
    } catch {
      /* some mobile browsers only allow notifications from a service worker */
    }
  }
}
const remainingOf = (t: TimerState, now: number) =>
  t.endsAt ? Math.max(0, Math.ceil((t.endsAt - now) / 1000)) : t.remainingSec;
export function FocusProvider({ children }: { children: ReactNode }) {
  const { t: tx, localeTag } = useLocale();
  const pathname = usePathname();
  const signedOut = pathname.startsWith("/login");
  const toast = useToast();
  const [timer, setTimer] = useState<TimerState | null>(null);
  const timerRef = useRef(timer);
  timerRef.current = timer;
  const [restored, setRestored] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [summary, setSummary] = useState<FocusSummary | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const finishing = useRef(false);
  // Restore a timer that was running before a reload or in another visit.
  useEffect(() => {
    if (signedOut) {
      setTimer(null);
      writeStorage(STORAGE_KEY, null);
      setRestored(true);
      return;
    }
    const saved = readStorage<TimerState>(STORAGE_KEY);
    if (saved) setTimer(saved);
    setRestored(true);
  }, [signedOut]);
  useEffect(() => {
    if (restored && !signedOut) writeStorage(STORAGE_KEY, timer);
  }, [timer, restored, signedOut]);
  const refreshSummary = useCallback(() => {
    if (signedOut) return;
    api<FocusSummary>("/api/focus")
      .then(setSummary)
      .catch(() => {});
  }, [signedOut]);
  useEffect(refreshSummary, [refreshSummary]);
  const running = !!timer?.endsAt;
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [running]);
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
            plannedSec: t.plannedSec,
            durationSec: Math.max(1, Math.round(durationSec)),
            completed,
            startedAt: new Date(t.startedAt).toISOString(),
          },
        });
        if (res.progress?.completion) {
          toast(
            "xp",
            `${t.target?.title ?? "Habit"} complete! +${res.progress.completion.xpAwarded} XP`,
          );
        }
        window.dispatchEvent(
          new CustomEvent(FOCUS_LOGGED_EVENT, { detail: res }),
        );
        refreshSummary();
      } catch (err) {
        toast("error", `Could not save focus: ${(err as Error).message}`);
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
        const long = cycle % LONG_BREAK_EVERY === 0;
        const breakSec = (long ? LONG_BREAK_MINUTES : SHORT_BREAK_MINUTES) * 60;
        notify(
          "Pomodoro done 🍅",
          long ? "Great run! Take a long break." : "Take a short break.",
        );
        toast(
          "quest",
          `🍅 Pomodoro done${t.target ? `: ${t.target.title}` : ""}`,
        );
        const at = Date.now();
        setTimer({
          ...t,
          phase: long ? "long" : "short",
          plannedSec: breakSec,
          endsAt: at + breakSec * 1000,
          remainingSec: breakSec,
          startedAt: at,
          cycle,
        });
      } else {
        notify("Break over", "Ready for the next pomodoro?");
        toast("info", "Break over. Ready for the next pomodoro?");
        setTimer({
          ...t,
          phase: "focus",
          plannedSec: t.focusSec,
          endsAt: null,
          remainingSec: t.focusSec,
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
  const start = useCallback((target: FocusTarget, minutes = 25) => {
    if (timerRef.current) {
      setSheetOpen(true);
      return;
    }
    const sec = Math.round(minutes * 60);
    const at = Date.now();
    setTimer({
      target,
      phase: "focus",
      plannedSec: sec,
      focusSec: sec,
      endsAt: at + sec * 1000,
      remainingSec: sec,
      startedAt: at,
      cycle: 0,
    });
    setNow(at);
    setSheetOpen(true);
  }, []);
  const pause = useCallback(() => {
    setTimer((t) =>
      t && t.endsAt
        ? { ...t, endsAt: null, remainingSec: remainingOf(t, Date.now()) }
        : t,
    );
  }, []);
  const resume = useCallback(() => {
    const at = Date.now();
    setNow(at);
    setTimer((t) =>
      t && !t.endsAt
        ? {
            ...t,
            endsAt: at + t.remainingSec * 1000,
            startedAt: t.startedAt || at,
          }
        : t,
    );
  }, []);
  const stop = useCallback(() => {
    setTimer((t) => {
      if (t && t.phase === "focus" && t.startedAt) {
        const ran = t.plannedSec - remainingOf(t, Date.now());
        if (ran >= 60) void logFocus(t, ran, false);
      }
      return null;
    });
    setSheetOpen(false);
  }, [logFocus]);
  const skip = useCallback(() => {
    setTimer((t) => {
      if (!t) return t;
      if (t.phase === "focus") {
        const ran = t.startedAt ? t.plannedSec - remainingOf(t, Date.now()) : 0;
        if (ran >= 60) void logFocus(t, ran, false);
        const breakSec = SHORT_BREAK_MINUTES * 60;
        const at = Date.now();
        return {
          ...t,
          phase: "short",
          plannedSec: breakSec,
          endsAt: at + breakSec * 1000,
          remainingSec: breakSec,
          startedAt: at,
        };
      }
      return {
        ...t,
        phase: "focus",
        plannedSec: t.focusSec,
        endsAt: null,
        remainingSec: t.focusSec,
        startedAt: 0,
      };
    });
  }, [logFocus]);
  const setMinutes = useCallback((minutes: number) => {
    const sec = minutes * 60;
    setTimer((t) =>
      t && !t.endsAt && t.phase === "focus" && !t.startedAt
        ? { ...t, plannedSec: sec, focusSec: sec, remainingSec: sec }
        : t,
    );
  }, []);
  useTaskReminders(signedOut, toast);
  const value = useMemo<FocusApi>(
    () => ({
      timer,
      remaining: timer ? remainingOf(timer, now) : 0,
      running,
      summary,
      sheetOpen,
      setSheetOpen,
      start,
      pause,
      resume,
      stop,
      skip,
      setMinutes,
    }),
    [
      timer,
      now,
      running,
      summary,
      sheetOpen,
      start,
      pause,
      resume,
      stop,
      skip,
      setMinutes,
    ],
  );
  return (
    <FocusContext.Provider value={value}>
      {children}
      {!signedOut && <FocusDock />}
    </FocusContext.Provider>
  );
}
/**
 * While the app is open, pops a notification + toast when a task's reminder time comes.
 * Checks open tasks every few minutes; each reminder fires once per browser.
 */
function useTaskReminders(
  signedOut: boolean,
  toast: (kind: "info", text: string) => void,
) {
  useEffect(() => {
    if (signedOut) return;
    let timers: ReturnType<typeof setTimeout>[] = [];
    const WINDOW_MS = 6 * 60 * 1000;
    const check = async () => {
      timers.forEach(clearTimeout);
      timers = [];
      const res = await api<{
        tasks: Task[];
      }>("/api/tasks?status=inbox,today,scheduled").catch(() => null);
      if (!res) return;
      const fired = new Set(readStorage<string[]>(FIRED_KEY) ?? []);
      const nowMs = Date.now();
      for (const t of res.tasks) {
        if (!t.reminderAt) continue;
        const key = `${t.id}@${t.reminderAt}`;
        const at = new Date(t.reminderAt).getTime();
        if (fired.has(key) || at > nowMs + WINDOW_MS || at < nowMs - WINDOW_MS)
          continue;
        timers.push(
          setTimeout(
            () => {
              const seen = new Set(readStorage<string[]>(FIRED_KEY) ?? []);
              if (seen.has(key)) return;
              seen.add(key);
              writeStorage(FIRED_KEY, [...seen].slice(-200));
              chime();
              notify("Task reminder", t.title);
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
