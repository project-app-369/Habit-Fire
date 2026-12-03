"use client";

import { SettingsSection } from "@/components/settings/SettingsShell";
import { SyncCard } from "@/components/settings/SyncCard";
import { useI18n } from "@/lib/i18n";
import { LOCAL_DB } from "@/local/flags";

export default function SyncSettingsPage() {
  const { m } = useI18n();
  return <SettingsSection title={m.settings.sections.sync.title}>{LOCAL_DB && <SyncCard />}</SettingsSection>;
}
