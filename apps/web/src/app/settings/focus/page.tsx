"use client";

import { SettingsSection } from "@/components/settings/SettingsShell";
import { PomodoroModeCard } from "@/components/focus/PomodoroLengths";
import { useI18n } from "@/lib/i18n";
import { BackgroundSwitches } from "@/components/focus/BackgroundSwitches";

/** Settings → Focus: Preset or Fine-tune lengths, then running in the background and the floating timer. */
export default function FocusSettingsPage() {
  const { m } = useI18n();
  return (
    <SettingsSection title={m.settings.sections.focus.title}>
      <PomodoroModeCard />
      <BackgroundSwitches hints />
    </SettingsSection>
  );
}
