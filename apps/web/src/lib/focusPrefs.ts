"use client";

import { useSyncExternalStore } from "react";

/**
 * Per-device focus timer options (Settings → Focus). They depend on what this browser can do, so
 * they live in localStorage, not in the account.
 * - background: the timer is driven from a Web Worker (not slowed down in a hidden tab), rings and
 *   notifies on time while the app is in the background, and keeps the screen on while it runs.
 * - onTop: the floating timer window (Picture-in-Picture) opens by itself when a block starts.
 */
export interface FocusPrefs {
  background: boolean;
  onTop: boolean;
}

const KEY = "hf.focus.prefs";
const DEFAULTS: FocusPrefs = { background: true, onTop: false };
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

/** What this browser supports, for the Settings switches and their notes. */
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
