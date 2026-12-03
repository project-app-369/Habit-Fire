"use client";

import { SettingsSection } from "@/components/settings/SettingsShell";
import { WheelPicker } from "@/components/ui/WheelPicker";
import { BREAK_OPTIONS, LONG_BREAK_OPTIONS } from "@/components/focus/FocusDock";
import { useFocus } from "@/components/focus/FocusProvider";
import { useToast } from "@/components/Toasts";
import { useI18n } from "@/lib/i18n";
import { BackgroundSwitches } from "@/components/focus/BackgroundSwitches";

export default function FocusSettingsPage() {
  const { m } = useI18n();
  const focus = useFocus();
  const toast = useToast();
  return (
    <SettingsSection title={m.settings.sections.focus.title}>
      <section className="card grid gap-4 p-4 sm:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-1">
          <WheelPicker
            label={m.profile.breakMinutes}
            unit={m.common.min}
            value={focus.breakMinutes}
            options={BREAK_OPTIONS}
            onChange={(v) => {
              focus.setBreakMinutes(v);
              toast("info", m.focus.breakSaved(v));
            }}
          />
          <span className="text-[11px] text-zinc-500">{m.profile.breakHint}</span>
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <WheelPicker
            label={m.profile.longBreakMinutes}
            unit={m.common.min}
            value={focus.longBreakMinutes}
            options={LONG_BREAK_OPTIONS}
            onChange={(v) => {
              focus.setLongBreakMinutes(v);
              toast("info", m.focus.longBreakSaved(v));
            }}
          />
          <span className="text-[11px] text-zinc-500">{m.profile.longBreakHint}</span>
        </div>
      </section>
      <BackgroundSwitches hints />
    </SettingsSection>
  );
}
