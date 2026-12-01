import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import * as Haptics from "expo-haptics";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import { DEFAULT_BREAK_MINUTES, DEFAULT_LONG_BREAK_MINUTES, breakMinutesAfter } from "@habit-fire/core";
import { api, type FocusLogResult, type FocusSummary } from "./api";
import { useAuth } from "./auth";
import { activeMessages } from "./locale";

export type FocusTarget = { kind: "task" | "habit"; id: string; title: string } | null;
export type FocusPhase = "focus" | "short" | "long";

export interface TimerState {
  target: FocusTarget;
  phase: FocusPhase;
  plannedSec: number;
  focusSec: number;
  /** Wall-clock end while running; null while paused. */
  endsAt: number | null;
  remainingSec: number;
  /** When the block first started (ms); 0 until it has run. */
  startedAt: number;
  cycle: number;
}

interface FocusApi {
  timer: TimerState | null;
  remaining: number;
  running: boolean;
  summary: FocusSummary | null;
  /** Bumps after each logged block so screens can refetch. */
  version: number;
  start: (target: FocusTarget, minutes?: number) => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  skip: () => void;
  setMinutes: (minutes: number) => void;
}

const FocusContext = createContext<FocusApi | null>(null);
const STORE_KEY = "habitfire.focus";
const NOTIFY_ID = "habitfire-focus-end";

export function useFocus(): FocusApi {
  const ctx = useContext(FocusContext);
  if (!ctx) throw new Error("useFocus must be used inside <FocusProvider>");
  return ctx;
}

const remainingOf = (t: TimerState, now: number) => (t.endsAt ? Math.max(0, Math.ceil((t.endsAt - now) / 1000)) : t.remainingSec);

/** Schedules the end-of-block alert so it fires even when the app is in the background. */
async function scheduleEnd(t: TimerState | null) {
  await Notifications.cancelScheduledNotificationAsync(NOTIFY_ID).catch(() => {});
  if (!t?.endsAt) return;
  const seconds = Math.max(1, Math.round((t.endsAt - Date.now()) / 1000));
  const { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") return;
  const m = activeMessages();
  await Notifications.scheduleNotificationAsync({
    identifier: NOTIFY_ID,
    content:
      t.phase === "focus"
        ? {
            title: m.focus.pomodoroDone,
            body: t.target ? m.mobile.pomodoroBody(t.target.title) : m.mobile.breakTime,
          }
        : { title: m.focus.breakOver, body: m.focus.breakOverBody },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds,
    },
  }).catch(() => {});
}

export function FocusProvider({ children }: { children: ReactNode }) {
  const { signedIn } = useAuth();
  const [timer, setTimer] = useState<TimerState | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [summary, setSummary] = useState<FocusSummary | null>(null);
  const [version, setVersion] = useState(0);
  const finishing = useRef(false);
  const loggedKey = useRef<string | null>(null);
  const restored = useRef(false);

  useEffect(() => {
    SecureStore.getItemAsync(STORE_KEY)
      .then((raw) => raw && setTimer(JSON.parse(raw) as TimerState))
      .catch(() => {})
      .finally(() => {
        restored.current = true;
      });
  }, []);

  useEffect(() => {
    if (!restored.current) return;
    if (timer) void SecureStore.setItemAsync(STORE_KEY, JSON.stringify(timer)).catch(() => {});
    else void SecureStore.deleteItemAsync(STORE_KEY).catch(() => {});
    void scheduleEnd(timer);
  }, [timer]);

  const refreshSummary = useCallback(() => {
    if (!signedIn) return;
    api<FocusSummary>("/api/focus")
      .then(setSummary)
      .catch(() => {});
  }, [signedIn]);

  useEffect(refreshSummary, [refreshSummary]);

  const running = !!timer?.endsAt;
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 500);
    const sub = AppState.addEventListener("change", (s) => s === "active" && setNow(Date.now()));
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, [running]);

  const logFocus = useCallback(
    async (t: TimerState, durationSec: number, completed: boolean) => {
      const key = String(t.startedAt);
      if (loggedKey.current === key) return;
      loggedKey.current = key;
      try {
        await api<FocusLogResult>("/api/focus", {
          body: {
            entityType: t.target?.kind,
            entityId: t.target?.id,
            plannedSec: t.plannedSec,
            durationSec: Math.max(1, Math.round(durationSec)),
            completed,
            startedAt: new Date(t.startedAt).toISOString(),
          },
        });
        setVersion((v) => v + 1);
        refreshSummary();
      } catch {
        /* offline: the block is lost, the timer keeps going */
      }
    },
    [refreshSummary],
  );

  const finishBlock = useCallback(
    async (t: TimerState) => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (t.phase === "focus") {
        await logFocus(t, t.plannedSec, true);
        const cycle = t.cycle + 1;
        const { long, minutes } = breakMinutesAfter(cycle, summary?.breakMinutes ?? DEFAULT_BREAK_MINUTES, summary?.longBreakMinutes ?? DEFAULT_LONG_BREAK_MINUTES);
        const breakSec = minutes * 60;
        const at = Date.now();
        setTimer({ ...t, phase: long ? "long" : "short", plannedSec: breakSec, endsAt: at + breakSec * 1000, remainingSec: breakSec, startedAt: at, cycle });
      } else {
        setTimer({ ...t, phase: "focus", plannedSec: t.focusSec, endsAt: null, remainingSec: t.focusSec, startedAt: 0 });
      }
    },
    [logFocus, summary?.breakMinutes, summary?.longBreakMinutes],
  );

  useEffect(() => {
    if (!timer?.endsAt || finishing.current || Date.now() < timer.endsAt) return;
    finishing.current = true;
    void finishBlock(timer).finally(() => {
      finishing.current = false;
    });
  }, [now, timer, finishBlock]);

  const start = useCallback((target: FocusTarget, minutes = 25) => {
    void Notifications.requestPermissionsAsync().catch(() => {});
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const sec = Math.round(minutes * 60);
    const at = Date.now();
    setNow(at);
    setTimer({ target, phase: "focus", plannedSec: sec, focusSec: sec, endsAt: at + sec * 1000, remainingSec: sec, startedAt: at, cycle: 0 });
  }, []);

  const pause = useCallback(() => {
    setTimer((t) => (t && t.endsAt ? { ...t, endsAt: null, remainingSec: remainingOf(t, Date.now()) } : t));
  }, []);

  const resume = useCallback(() => {
    const at = Date.now();
    setNow(at);
    setTimer((t) => (t && !t.endsAt ? { ...t, endsAt: at + t.remainingSec * 1000, startedAt: t.startedAt || at } : t));
  }, []);

  const stop = useCallback(() => {
    if (timer && timer.phase === "focus" && timer.startedAt) {
      const ran = timer.plannedSec - remainingOf(timer, Date.now());
      if (ran >= 60) void logFocus(timer, ran, false);
    }
    setTimer(null);
  }, [timer, logFocus]);

  const skip = useCallback(() => {
    if (!timer) return;
    if (timer.phase === "focus") {
      const ran = timer.startedAt ? timer.plannedSec - remainingOf(timer, Date.now()) : 0;
      if (ran >= 60) void logFocus(timer, ran, false);
      const breakSec = (summary?.breakMinutes ?? DEFAULT_BREAK_MINUTES) * 60;
      const at = Date.now();
      setTimer({ ...timer, phase: "short", plannedSec: breakSec, endsAt: at + breakSec * 1000, remainingSec: breakSec, startedAt: at });
    } else {
      setTimer({ ...timer, phase: "focus", plannedSec: timer.focusSec, endsAt: null, remainingSec: timer.focusSec, startedAt: 0 });
    }
  }, [timer, logFocus, summary?.breakMinutes]);

  const setMinutes = useCallback((minutes: number) => {
    const sec = minutes * 60;
    setTimer((t) => (t && !t.endsAt && t.phase === "focus" && !t.startedAt ? { ...t, plannedSec: sec, focusSec: sec, remainingSec: sec } : t));
  }, []);

  const value = useMemo<FocusApi>(
    () => ({ timer, remaining: timer ? remainingOf(timer, now) : 0, running, summary, version, start, pause, resume, stop, skip, setMinutes }),
    [timer, now, running, summary, version, start, pause, resume, stop, skip, setMinutes],
  );

  return <FocusContext.Provider value={value}>{children}</FocusContext.Provider>;
}

export function clock(sec: number) {
  return `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
}
