"use client";

import { Switch } from "@/components/ui/Switch";
import { setFocusPrefs, useFocusPrefs } from "@/lib/focusPrefs";
import { useT } from "@/lib/i18n";

/**
 * Settings → Focus: "Auto start breaks" and "Auto start the next pomodoro". The second only acts on
 * a task or habit with a set number of pomodoros, and stops once that number is reached. Per device.
 */
export function AutoFocusCard() {
  const m = useT();
  const prefs = useFocusPrefs();
  const t = m.focus.auto;
  return (
    <section className="card flex flex-col gap-3 p-4">
      <h3 className="eyebrow">{t.title}</h3>
      <Switch on={prefs.autoBreak} onChange={(on) => setFocusPrefs({ autoBreak: on })} label={t.breakLabel} />
      <Switch on={prefs.autoNext} onChange={(on) => setFocusPrefs({ autoNext: on })} label={t.nextLabel} />
    </section>
  );
}
