"use client";

import { SettingsSection } from "@/components/settings/SettingsShell";
import { PomodoroModeCard } from "@/components/focus/PomodoroLengths";
import { useI18n } from "@/lib/i18n";

/**
 * Settings → Focus: only Preset or Fine-tune. The lengths themselves, and the "run in the
 * background" / "always on top" toggles, are on the Pomodoro screen.
 */
export default function FocusSettingsPage() {
  const { m } = useI18n();
  return (
    <SettingsSection title={m.settings.sections.focus.title}>
      <PomodoroModeCard />
    </SettingsSection>
  );
}
