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
import { getFocusPrefs, resolveFocusMinutes, setFocusPrefs, useFocusPrefs } from "@/lib/focus-prefs";
import { remainingSeconds as remainingOf } from "@/lib/focus-clock";
import { isTimerSnapshot } from "@/lib/focus-storage";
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
  ready: boolean;
  timer: TimerState | null;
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
const FocusClockContext = createContext(0);
/** Subscribe only countdown displays to wall-clock ticks. */
export function useFocusClock() {
  return useContext(FocusClockContext);
}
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
export function FocusProvider({ children }: { children: ReactNode }) {
  const { t: tx, localeTag } = useLocale();
  const pathname = usePathname();
  const prefs = useFocusPrefs();
  const prefsRef = useRef(prefs); prefsRef.current=prefs;
  const signedOut = pathname.startsWith("/login");
  const toast = useToast();
  const [timer, setTimer] = useState<TimerState | null>(null);
  const timerRef = useRef(timer);
  timerRef.current = timer;
  const commitTimer = useCallback((next: TimerState | null) => {
    timerRef.current = next;
    setTimer(next);
  }, []);
  const [restored, setRestored] = useState(false);
  useEffect(()=>{const clear=()=>{commitTimer(null);setSheetOpen(false);writeStorage(STORAGE_KEY,null);};window.addEventListener("ascend:auth-required",clear);return()=>window.removeEventListener("ascend:auth-required",clear);},[commitTimer]);
  const [now, setNow] = useState(() => Date.now());
  const [summary, setSummary] = useState<FocusSummary | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const finishing = useRef(false);
  // Restore a timer that was running before a reload or in another visit.
  useEffect(() => {
    if (signedOut) {
      commitTimer(null);
      writeStorage(STORAGE_KEY, null);
      setRestored(true);
      return;
    }
    const saved = readStorage<unknown>(STORAGE_KEY);
    if (isTimerSnapshot(saved)) commitTimer(saved);
    else if (saved !== null) writeStorage(STORAGE_KEY, null);
    setRestored(true);
  }, [signedOut, commitTimer]);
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
  useEffect(()=>{if(signedOut)return;let active=true;api<{user:{focusShortMinutes:number;focusLongMinutes:number}}>("/api/profile").then(({user})=>{if(active)setFocusPrefs({short:user.focusShortMinutes,long:user.focusLongMinutes});}).catch(()=>{});return()=>{active=false;};},[signedOut]);
  const running = !!timer?.endsAt;
  useEffect(() => {
    if (!running) return;
    const tick = () => setNow(Date.now());
    const id = setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
    };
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
        if (timerRef.current !== t) return;
        const cycle = t.cycle + 1;
        const long = cycle % LONG_BREAK_EVERY === 0;
        const breakSec = (long ? prefsRef.current.long : prefsRef.current.short) * 60;
        notify(
          "Pomodoro done",
          long ? "Great run! Take a long break." : "Take a short break.",
        );
        toast("quest", `Pomodoro done${t.target ? `: ${t.target.title}` : ""}`);
        const at = Date.now();
        commitTimer({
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
    [logFocus, toast, commitTimer],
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
  const start = useCallback(
    (target: FocusTarget, minutes?: number) => {
      if (timerRef.current) {
        setSheetOpen(true);
        return;
      }
      const sec = Math.round(resolveFocusMinutes(getFocusPrefs(),target?.kind,minutes) * 60);
      const at = Date.now();
      commitTimer({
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
    },
    [commitTimer],
  );
  const pause = useCallback(() => {
    const timer = timerRef.current;
    if (timer?.endsAt)
      commitTimer({
        ...timer,
        endsAt: null,
        remainingSec: remainingOf(timer, Date.now()),
      });
  }, [commitTimer]);
  const resume = useCallback(() => {
    const timer = timerRef.current;
    const at = Date.now();
    setNow(at);
    if (timer && !timer.endsAt)
      commitTimer({
        ...timer,
        endsAt: at + timer.remainingSec * 1000,
        startedAt: timer.startedAt || at,
      });
  }, [commitTimer]);
  const stop = useCallback(() => {
    const timer = timerRef.current;
    commitTimer(null);
    setSheetOpen(false);
    if (timer?.phase === "focus" && timer.startedAt) {
      const ran = timer.plannedSec - remainingOf(timer, Date.now());
      if (ran >= 60) void logFocus(timer, ran, false);
    }
  }, [logFocus, commitTimer]);
  const skip = useCallback(() => {
    const timer = timerRef.current;
    if (!timer) return;
    if (timer.phase === "focus") {
      const ran = timer.startedAt
        ? timer.plannedSec - remainingOf(timer, Date.now())
        : 0;
      const breakSec = prefsRef.current.short * 60;
      const at = Date.now();
      commitTimer({
        ...timer,
        phase: "short",
        plannedSec: breakSec,
        endsAt: at + breakSec * 1000,
        remainingSec: breakSec,
        startedAt: at,
      });
      setNow(at);
      if (ran >= 60) void logFocus(timer, ran, false);
    } else
      commitTimer({
        ...timer,
        phase: "focus",
        plannedSec: timer.focusSec,
        endsAt: null,
        remainingSec: timer.focusSec,
        startedAt: 0,
      });
  }, [logFocus, commitTimer]);
  const setMinutes = useCallback(
    (minutes: number) => {
      const timer = timerRef.current;
      if (!Number.isFinite(minutes) || minutes < 1 || minutes > 120) return;
      const sec = Math.round(minutes * 60);
      if (timer && !timer.endsAt && timer.phase === "focus" && !timer.startedAt)
        commitTimer({
          ...timer,
          plannedSec: sec,
          focusSec: sec,
          remainingSec: sec,
        });
    },
    [commitTimer],
  );
  useEffect(()=>{const hide=()=>{if(document.hidden&&!prefsRef.current.background)pause();};document.addEventListener("visibilitychange",hide);return()=>document.removeEventListener("visibilitychange",hide);},[pause]);
  useTaskReminders(signedOut, toast);
  const value = useMemo<FocusApi>(
    () => ({
      ready: restored && !signedOut,
      timer,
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
      restored,
      signedOut,
      timer,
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
    <FocusClockContext.Provider value={timer ? remainingOf(timer, now) : 0}>
      <FocusContext.Provider value={value}>
        {children}
        {!signedOut && <FocusDock />}
      </FocusContext.Provider>
    </FocusClockContext.Provider>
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
      const savedFired = readStorage<unknown>(FIRED_KEY);
      const fired = new Set(Array.isArray(savedFired) ? savedFired.filter((v): v is string => typeof v === "string") : []);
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
              const savedSeen = readStorage<unknown>(FIRED_KEY);
              const seen = new Set(Array.isArray(savedSeen) ? savedSeen.filter((v): v is string => typeof v === "string") : []);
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
