"use client";

import { SettingsSection } from "@/components/settings/SettingsShell";
import { LocalDataCard } from "@/components/LocalDataCard";
import { InstallApp } from "@/components/InstallApp";
import { useI18n } from "@/lib/i18n";
import { LOCAL_DB } from "@/local/flags";

export default function DataSettingsPage() {
  const { m } = useI18n();
  return (
    <SettingsSection title={m.settings.sections.data.title}>
      {LOCAL_DB && <InstallApp />}
      {LOCAL_DB && <LocalDataCard />}
    </SettingsSection>
  );
}
