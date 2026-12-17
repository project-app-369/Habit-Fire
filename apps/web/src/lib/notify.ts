"use client";

import { getFocusPrefs } from "./focusPrefs";

/** Fired on window after the notification permission prompt is answered, so screens can follow it. */
export const NOTIFY_PERM_EVENT = "hf:notify-perm";

export type NotifyPermission = NotificationPermission | "unsupported";

export function notifyPermission(): NotifyPermission {
  return typeof Notification === "undefined" ? "unsupported" : Notification.permission;
}

/**
 * Asks for permission to show notifications. Call it inside a click (or a timer start): browsers
 * ignore requests that do not come from something the user pressed.
 */
export async function askNotifyPermission(): Promise<NotifyPermission> {
  if (typeof Notification === "undefined") return "unsupported";
  if (Notification.permission !== "default") return Notification.permission;
  const answer = await Notification.requestPermission().catch(() => Notification.permission);
  window.dispatchEvent(new Event(NOTIFY_PERM_EVENT));
  return answer;
}

/** What a notification is about: each kind has its own switch in Settings → Notifications. */
export type NotifyKind = "timer" | "task";

/**
 * Shows a system notification (Pomodoro block ended, task due, task reminder) when the app is not
 * what the user is looking at: the tab is hidden, the window is minimised, or another window has
 * focus. While the app is in front the toast is enough. Phones show notifications only through the
 * service worker, so that comes first; a desktop browser without one falls back to `new Notification`.
 * `force` shows it even while the app is in front (the "Send a test" button).
 */
export function showNotification(kind: NotifyKind, title: string, body: string, opts: { tag?: string; force?: boolean; url?: string } = {}) {
  if (typeof window === "undefined") return;
  if (kind === "timer") navigator.vibrate?.([120, 60, 120]);
  const prefs = getFocusPrefs();
  if (!opts.force && !(kind === "timer" ? prefs.notifyTimer : prefs.notifyTasks)) return;
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  const away = document.visibilityState !== "visible" || !document.hasFocus();
  if (!away && !opts.force) return;
  const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  const options: NotificationOptions & { renotify?: boolean } = {
    body,
    icon: `${base}/icon.svg`,
    badge: `${base}/icon.svg`,
    tag: opts.tag ?? `habitfire-${kind}`,
    renotify: true,
    data: { url: `${base}${opts.url ?? (kind === "timer" ? "/focus" : "/tasks")}` },
  };
  const fallback = () => {
    try {
      const n = new Notification(title, options);
      n.onclick = () => {
        window.focus();
        n.close();
      };
    } catch {
      /* this browser only notifies through a service worker, and there is none */
    }
  };
  const sw = navigator.serviceWorker;
  if (!sw) return fallback();
  void sw
    .getRegistration()
    .then((reg) => (reg ? reg.showNotification(title, options) : fallback()))
    .catch(fallback);
}
