"use client";

import { useEffect, useState } from "react";
import { BellOff, BellRing, Send } from "lucide-react";
import { Switch } from "@/components/ui/Switch";
import { setFocusPrefs, useFocusPrefs } from "@/lib/focusPrefs";
import { NOTIFY_PERM_EVENT, askNotifyPermission, notifyPermission, showNotification, type NotifyPermission } from "@/lib/notify";
import { useT } from "@/lib/i18n";

/**
 * Settings → Notifications: whether this device may show notifications (with a button to allow them
 * and one to send a test), then a switch for each kind: Pomodoro ends, task due.
 */
export function NotificationsCard() {
  const m = useT();
  const t = m.focus.notify;
  const prefs = useFocusPrefs();
  const [perm, setPerm] = useState<NotifyPermission | null>(null);
  useEffect(() => {
    const read = () => setPerm(notifyPermission());
    read();
    window.addEventListener(NOTIFY_PERM_EVENT, read);
    // The answer can also change in the browser's site settings while this page is open.
    window.addEventListener("focus", read);
    return () => {
      window.removeEventListener(NOTIFY_PERM_EVENT, read);
      window.removeEventListener("focus", read);
    };
  }, []);

  const granted = perm === "granted";
  // Only a blocked or unsupported device gets a line: there is no button there to explain the state.
  const problem = perm === "denied" ? t.denied : perm === "unsupported" ? t.unsupported : "";

  return (
    <>
      <section className="card flex flex-col gap-3 p-4">
        <div className="flex items-center gap-3">
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${granted ? "bg-accent/15 text-accent" : "bg-white/[0.06] text-zinc-400"}`}>
            {granted ? <BellRing className="h-[1.125rem] w-[1.125rem]" /> : <BellOff className="h-[1.125rem] w-[1.125rem]" />}
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-sm font-semibold text-zinc-100">{t.permission}</span>
            {problem && (
              <span className={`text-xs leading-snug ${perm === "denied" ? "text-amber-500" : "text-zinc-500"}`} aria-live="polite">
                {problem}
              </span>
            )}
          </span>
        </div>
        {perm === "default" && (
          <button type="button" className="btn btn-primary self-start" onClick={() => void askNotifyPermission().then(setPerm)}>
            <BellRing className="h-4 w-4" /> {t.allow}
          </button>
        )}
        {granted && (
          <button type="button" className="btn btn-ghost self-start" onClick={() => showNotification("timer", t.testTitle, t.testBody, { force: true, tag: "habitfire-test" })}>
            <Send className="h-4 w-4" /> {t.test}
          </button>
        )}
      </section>
      <section className="card flex flex-col gap-3 p-4">
        <Switch on={prefs.notifyTimer} onChange={(on) => setFocusPrefs({ notifyTimer: on })} label={t.timer} />
        <Switch on={prefs.notifyTasks} onChange={(on) => setFocusPrefs({ notifyTasks: on })} label={t.tasks} />
      </section>
    </>
  );
}
