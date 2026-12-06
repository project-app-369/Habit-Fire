"use client";

import { SettingsSection, useSettingsUser } from "@/components/settings/SettingsShell";
import { AccountCard } from "@/components/settings/AccountCard";
import { useI18n } from "@/lib/i18n";

/** Language, time zone and day start. Name, picture, the account and sync are on Profile. */
export default function AccountSettingsPage() {
  const { user, saved } = useSettingsUser();
  const { m } = useI18n();
  return <SettingsSection title={m.settings.sections.account.title}>{user ? <AccountCard user={user} onSaved={saved} /> : <div className="skeleton h-64" />}</SettingsSection>;
}
