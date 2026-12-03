"use client";

import { useEffect, useState } from "react";
import { BellRing, PictureInPicture2 } from "lucide-react";
import { focusSupport, requestPip, setFocusPrefs, useFocusPrefs } from "@/lib/focusPrefs";
import { useT } from "@/lib/i18n";

/**
 * On the Pomodoro screen: "Run in the background" and "Always on top of other windows" as two
 * toggle buttons (per device, kept in localStorage). Turning "on top" on while a timer exists
 * opens the floating timer straight away (the press is the go-ahead browsers want for a window);
 * turning it off closes it. A browser that cannot float a timer shows the button disabled.
 */
export function FocusToggles({ hasTimer = false, className = "" }: { hasTimer?: boolean; className?: string }) {
  const m = useT();
  const prefs = useFocusPrefs();
  const [support, setSupport] = useState<ReturnType<typeof focusSupport> | null>(null);
  const [perm, setPerm] = useState<NotificationPermission | "none">("none");
  useEffect(() => {
    setSupport(focusSupport());
    if (typeof Notification !== "undefined") setPerm(Notification.permission);
  }, []);
  const canFloat = !support || support.docPip || support.videoPip;
  const onTop = prefs.onTop && canFloat;

  return (
    <div className={`flex w-full flex-col items-center gap-1.5 ${className}`}>
      <div className="flex flex-wrap items-center justify-center gap-2" role="group" aria-label={m.focus.optionsLabel}>
        <button
          type="button"
          className="focus-toggle"
          data-on={prefs.background}
          aria-pressed={prefs.background}
          title={m.focus.backgroundHint}
          onClick={() => {
            const on = !prefs.background;
            setFocusPrefs({ background: on });
            // Ask now, while the user is pressing something: browsers ignore requests made later on their own.
            if (on && typeof Notification !== "undefined" && Notification.permission === "default") {
              void Notification.requestPermission().then(setPerm);
            }
          }}
        >
          <BellRing className="h-4 w-4" aria-hidden />
          <span>{m.focus.backgroundShort}</span>
        </button>
        <button
          type="button"
          className="focus-toggle"
          data-on={onTop}
          aria-pressed={onTop}
          disabled={!canFloat}
          title={canFloat ? m.focus.onTopHint : m.focus.noPip}
          onClick={() => {
            const on = !prefs.onTop;
            setFocusPrefs({ onTop: on });
            if (hasTimer) requestPip(on);
          }}
        >
          <PictureInPicture2 className="h-4 w-4" aria-hidden />
          <span>{m.focus.onTopShort}</span>
        </button>
      </div>
      {prefs.background && perm === "denied" && <p className="max-w-xs text-center text-xs text-amber-500">{m.focus.notifyOff}</p>}
    </div>
  );
}
