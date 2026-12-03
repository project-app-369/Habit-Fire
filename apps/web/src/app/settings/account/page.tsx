"use client";

import { SettingsSection, useSettingsUser } from "@/components/settings/SettingsShell";
import { AccountCard } from "@/components/settings/AccountCard";
import { SyncCard } from "@/components/settings/SyncCard";
import { useI18n } from "@/lib/i18n";
import { LOCAL_DB } from "@/local/flags";

/** Language, name, time zone and day start, then (Pages build) sign-in and cloud sync. */
export default function AccountSettingsPage() {
  const { user, saved } = useSettingsUser();
  const { m } = useI18n();
  return (
    <SettingsSection title={m.settings.sections.account.title}>
      {user ? <AccountCard user={user} onSaved={saved} /> : <div className="skeleton h-64" />}
      {LOCAL_DB && <SyncCard />}
    </SettingsSection>
  );
}
