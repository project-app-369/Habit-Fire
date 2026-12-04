"use client";

import { SettingsSection } from "@/components/settings/SettingsShell";
import { NotificationsCard } from "@/components/settings/NotificationsCard";
import { useI18n } from "@/lib/i18n";

/** Settings → Notifications: allow them on this device, send a test, and pick which ones to get. */
export default function NotificationSettingsPage() {
  const { m } = useI18n();
  return (
    <SettingsSection title={m.settings.sections.notifications.title}>
      <NotificationsCard />
    </SettingsSection>
  );
}
