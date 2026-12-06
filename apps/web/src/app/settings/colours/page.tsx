"use client";

import { SettingsSection, useSettingsUser } from "@/components/settings/SettingsShell";
import { TraitColorsCard } from "@/components/settings/TraitColorsCard";
import { CustomTraitColorsCard } from "@/components/settings/CustomTraitColorsCard";
import { useI18n } from "@/lib/i18n";

export default function ColoursSettingsPage() {
  const { user, saved } = useSettingsUser();
  const { m } = useI18n();
  return (
    <SettingsSection title={m.settings.sections.colours.title}>
      {user ? <TraitColorsCard colors={user.traitColors ?? {}} onSaved={saved} /> : <div className="skeleton h-64" />}
      <CustomTraitColorsCard />
    </SettingsSection>
  );
}
