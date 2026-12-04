"use client";

import { useSyncExternalStore } from "react";

/**
 * Per-device focus timer options (Settings → Focus picks the mode; the toggles sit on the Pomodoro screen). They depend on what this browser can do, so
 * they live in localStorage, not in the account.
 * - background: the timer is driven from a Web Worker (not slowed down in a hidden tab), rings and
 *   notifies on time while the app is in the background, and keeps the screen on while it runs.
 * - onTop: the floating timer window (Picture-in-Picture) opens by itself when a block starts.
 * - mode: how lengths are picked. "preset" offers a few fixed focus · break · long break sets;
 *   "fine" lets you choose each length to the minute.
 * - focusMinutes: length of a free focus block (habits and tasks keep their own length).
 * - countUp: the timer counts up from zero (Reverse Pomodoro) and the break is earned from the time
 *   focused; a session that reaches the focus length counts as one pomodoro.
 * - autoBreak: the break starts by itself when a focus block ends (off: it waits for play).
 * - autoNext: on a task or habit with a set number of pomodoros, the next focus block starts by
 *   itself when the break ends, until that number is reached.
 * - notifyTimer / notifyTasks: system notifications when a Pomodoro block ends and when a task
 *   comes due (or its reminder time comes). The in-app toast shows either way.
 */
export type PomodoroMode = "preset" | "fine";

export interface FocusPrefs {
  background: boolean;
  onTop: boolean;
  mode: PomodoroMode;
  focusMinutes: number;
  countUp: boolean;
  autoBreak: boolean;
  autoNext: boolean;
  notifyTimer: boolean;
  notifyTasks: boolean;
}

/** Fixed sets for Preset mode: focus, short break and long break (after every 4th), in minutes. */
export const POMODORO_PRESETS = [
  { key: "short", focus: 15, brk: 3, long: 10 },
  { key: "classic", focus: 25, brk: 5, long: 20 },
  { key: "long", focus: 50, brk: 10, long: 30 },
  { key: "deep", focus: 90, brk: 15, long: 30 },
] as const;
export type PomodoroPreset = (typeof POMODORO_PRESETS)[number];

/** Fine-tune range for a focus block, in minutes. */
export const MIN_FOCUS_MINUTES = 1;
export const MAX_FOCUS_MINUTES = 180;

/** The preset whose three lengths match, if any. */
export function matchPreset(focus: number, brk: number, long: number): PomodoroPreset | undefined {
  return POMODORO_PRESETS.find((p) => p.focus === focus && p.brk === brk && p.long === long);
}

const KEY = "hf.focus.prefs";
const DEFAULTS: FocusPrefs = { background: true, onTop: false, mode: "preset", focusMinutes: 25, countUp: false, autoBreak: true, autoNext: true, notifyTimer: true, notifyTasks: true };
const listeners = new Set<() => void>();
let cache: FocusPrefs | null = null;

function read(): FocusPrefs {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    cache = raw ? { ...DEFAULTS, ...(JSON.parse(raw) as Partial<FocusPrefs>) } : DEFAULTS;
  } catch {
    cache = DEFAULTS;
  }
  return cache;
}

export function getFocusPrefs(): FocusPrefs {
  return typeof window === "undefined" ? DEFAULTS : read();
}

export function setFocusPrefs(patch: Partial<FocusPrefs>) {
  cache = { ...read(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    /* private mode: kept for this visit */
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    cache = null;
    l();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

export function useFocusPrefs(): FocusPrefs {
  return useSyncExternalStore(subscribe, getFocusPrefs, () => DEFAULTS);
}

/**
 * Opens (true) or closes (false) the floating timer from anywhere: the focus dock, which owns the
 * window, listens for this. Call it inside a click handler so the browser lets the window open.
 */
export function requestPip(open: boolean) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent<boolean>("hf:pip", { detail: open }));
}

/** What this browser supports, for the Pomodoro screen toggles and their notes. */
export function focusSupport() {
  if (typeof window === "undefined") return { worker: false, notify: false, wakeLock: false, docPip: false, videoPip: false };
  const v = document.createElement("video") as HTMLVideoElement & { requestPictureInPicture?: unknown };
  return {
    worker: typeof Worker !== "undefined",
    notify: typeof Notification !== "undefined",
    wakeLock: "wakeLock" in navigator,
    docPip: "documentPictureInPicture" in window,
    videoPip: !!document.pictureInPictureEnabled && typeof v.requestPictureInPicture === "function",
  };
}

/**
 * A ticking clock that keeps time in a hidden tab: browsers slow setInterval on a hidden page to
 * once a minute or less, but not timers inside a dedicated worker. Calls `onTick` about every
 * second and once more right at `endsAt`. Falls back to the page's own timers without Worker.
 */
export function startWorkerClock(endsAt: number, onTick: () => void): () => void {
  if (typeof Worker === "undefined" || typeof Blob === "undefined") {
    const id = setInterval(onTick, 1000);
    const end = setTimeout(onTick, Math.max(0, endsAt - Date.now()));
    return () => {
      clearInterval(id);
      clearTimeout(end);
    };
  }
  const src = `let i,e;onmessage=(m)=>{clearInterval(i);clearTimeout(e);if(m.data==null)return;i=setInterval(()=>postMessage(0),1000);e=setTimeout(()=>postMessage(1),Math.max(0,m.data-Date.now()))};`;
  const url = URL.createObjectURL(new Blob([src], { type: "text/javascript" }));
  const w = new Worker(url);
  w.onmessage = () => onTick();
  w.postMessage(endsAt);
  return () => {
    w.postMessage(null);
    w.terminate();
    URL.revokeObjectURL(url);
  };
}
