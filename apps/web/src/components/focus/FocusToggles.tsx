"use client";

import { useEffect, useState } from "react";
import { BellRing, PictureInPicture2 } from "lucide-react";
import { focusSupport, requestPip, setFocusPrefs, useFocusPrefs } from "@/lib/focusPrefs";
import { useT } from "@/lib/i18n";

/** Fired after the notification permission prompt is answered, so the note under the timer can follow it. */
const PERM_EVENT = "hf:notify-perm";

/**
 * The Pomodoro screen's icon row, top right: "Run in the background" (bell) and "Always on top of
 * other windows" (picture-in-picture) as icon toggles (per device, kept in localStorage), followed by
 * whatever icon buttons the screen adds (full screen, minimise). An icon that is on fills with the
 * accent and switches to the contrasting ink; each has a tooltip and a spoken name.
 * Turning "on top" on while a timer exists opens the floating timer straight away (the press is the
 * go-ahead browsers want for a window); turning it off closes it. A browser that cannot float a timer
 * shows that icon disabled.
 */
export function FocusToggles({ hasTimer = false, className = "", children }: { hasTimer?: boolean; className?: string; children?: React.ReactNode }) {
  const m = useT();
  const prefs = useFocusPrefs();
  const [support, setSupport] = useState<ReturnType<typeof focusSupport> | null>(null);
  useEffect(() => setSupport(focusSupport()), []);
  const canFloat = !support || support.docPip || support.videoPip;
  const onTop = prefs.onTop && canFloat;

  return (
    <div className={`flex items-center gap-1 ${className}`} role="group" aria-label={m.focus.optionsLabel}>
      <button
        type="button"
        className="focus-icon"
        data-on={prefs.background}
        aria-pressed={prefs.background}
        aria-label={m.focus.background}
        title={`${m.focus.background}: ${m.focus.backgroundHint}`}
        onClick={() => {
          const on = !prefs.background;
          setFocusPrefs({ background: on });
          // Ask now, while the user is pressing something: browsers ignore requests made later on their own.
          if (on && typeof Notification !== "undefined" && Notification.permission === "default") {
            void Notification.requestPermission().then(() => window.dispatchEvent(new Event(PERM_EVENT)));
          }
        }}
      >
        <BellRing aria-hidden />
      </button>
      <button
        type="button"
        className="focus-icon"
        data-on={onTop}
        aria-pressed={onTop}
        disabled={!canFloat}
        aria-label={m.focus.onTop}
        title={canFloat ? `${m.focus.onTop}: ${m.focus.onTopHint}` : m.focus.noPip}
        onClick={() => {
          const on = !prefs.onTop;
          setFocusPrefs({ onTop: on });
          if (hasTimer) requestPip(on);
        }}
      >
        <PictureInPicture2 aria-hidden />
      </button>
      {children}
    </div>
  );
}

/** Under the timer: a line when "Run in the background" is on but this site's notifications are blocked. */
export function FocusNotifyNote() {
  const m = useT();
  const prefs = useFocusPrefs();
  const [perm, setPerm] = useState<NotificationPermission | "none">("none");
  useEffect(() => {
    const read = () => typeof Notification !== "undefined" && setPerm(Notification.permission);
    read();
    window.addEventListener(PERM_EVENT, read);
    return () => window.removeEventListener(PERM_EVENT, read);
  }, [prefs.background]);
  if (!prefs.background || perm !== "denied") return null;
  return <p className="max-w-xs text-center text-xs text-amber-500">{m.focus.notifyOff}</p>;
}
