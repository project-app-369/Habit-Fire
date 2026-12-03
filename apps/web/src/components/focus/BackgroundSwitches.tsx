"use client";

import { useEffect, useState } from "react";
import { Switch } from "@/components/ui/Switch";
import { focusSupport, setFocusPrefs, useFocusPrefs } from "@/lib/focusPrefs";
import { useT } from "@/lib/i18n";

/**
 * Settings → Focus: "Run in the background" and "Always on top of other windows", per device.
 * `hints` adds a line under each switch on what it does (the full edition); Minimalism keeps only
 * the notes about what this browser cannot do.
 */
export function BackgroundSwitches({ hints = false }: { hints?: boolean }) {
  const m = useT();
  const prefs = useFocusPrefs();
  const [support, setSupport] = useState<ReturnType<typeof focusSupport> | null>(null);
  const [perm, setPerm] = useState<NotificationPermission | "none">("none");
  useEffect(() => {
    setSupport(focusSupport());
    if (typeof Notification !== "undefined") setPerm(Notification.permission);
  }, []);
  const canFloat = !!support && (support.docPip || support.videoPip);

  return (
    <section className="card flex flex-col gap-4 p-4">
      <Switch
        on={prefs.background}
        label={m.focus.background}
        note={hints ? m.focus.backgroundHint : undefined}
        onChange={(on) => {
          setFocusPrefs({ background: on });
          // Ask now, while the user is pressing something: browsers ignore requests made later on their own.
          if (on && typeof Notification !== "undefined" && Notification.permission === "default") {
            void Notification.requestPermission().then(setPerm);
          }
        }}
      />
      {prefs.background && perm === "denied" && <p className="-mt-2 text-xs text-amber-500">{m.focus.notifyOff}</p>}
      <Switch on={prefs.onTop && canFloat} disabled={!!support && !canFloat} label={m.focus.onTop} note={hints ? m.focus.onTopHint : undefined} onChange={(on) => setFocusPrefs({ onTop: on })} />
      {support && !canFloat && <p className="-mt-2 text-xs text-zinc-500">{m.focus.noPip}</p>}
      {hints && <p className="border-t border-line pt-3 text-xs leading-snug text-zinc-500">{m.focus.limits}</p>}
    </section>
  );
}
