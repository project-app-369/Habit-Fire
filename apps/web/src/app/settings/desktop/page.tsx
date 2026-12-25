"use client";

import { SettingsSection } from "@/components/settings/SettingsShell";
import { DesktopCard } from "@/components/settings/DesktopCard";
import { useI18n } from "@/lib/i18n";

/** Settings → Windows app: launch at startup, tray and daily reminder (empty in a normal browser). */
export default function DesktopSettingsPage() {
  const { locale } = useI18n();
  return (
    <SettingsSection title={locale === "vi" ? "Ứng dụng Windows" : "Windows app"}>
      <DesktopCard />
    </SettingsSection>
  );
}
