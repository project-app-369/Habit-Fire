"use client";

import { SettingsSection } from "@/components/settings/SettingsShell";
import { ArchivedHabitsCard } from "@/components/settings/ArchivedHabitsCard";
import { useI18n } from "@/lib/i18n";

export default function ArchivedSettingsPage() {
  const { m } = useI18n();
  return (
    <SettingsSection title={m.settings.sections.archived.title}>
      <ArchivedHabitsCard />
    </SettingsSection>
  );
}
