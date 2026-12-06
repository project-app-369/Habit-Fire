"use client";

import { SettingsSection } from "@/components/settings/SettingsShell";
import { PomodoroModeCard } from "@/components/focus/PomodoroLengths";
import { AutoFocusCard } from "@/components/focus/AutoFocusCard";
import { FocusEffectPicker } from "@/components/focus/effects/FocusEffect";
import { useI18n } from "@/lib/i18n";

/**
 * Settings → Focus: Preset or Fine-tune, auto break / auto next pomodoro, and the effect that plays around the timer while it runs. The lengths themselves, and the "run in the
 * background" / "always on top" toggles, are on the Pomodoro screen.
 */
export default function FocusSettingsPage() {
  const { m } = useI18n();
  return (
    <SettingsSection title={m.settings.sections.focus.title}>
      <PomodoroModeCard />
      <AutoFocusCard />
      <FocusEffectPicker />
    </SettingsSection>
  );
}
