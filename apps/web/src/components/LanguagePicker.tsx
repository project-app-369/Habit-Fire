"use client";

import { Languages } from "lucide-react";
import { LOCALES, LOCALE_INFO, type Locale } from "@habit-fire/core";
import { Segmented } from "@/components/ui/Segmented";
import { useI18n } from "@/lib/i18n";

/**
 * Language selector buttons (no dropdown). Each option is written in its own language so a
 * person can always find theirs. `onChange` runs after the interface has switched.
 */
export function LanguagePicker({ onChange, label = true, className = "" }: { onChange?: (l: Locale) => void; label?: boolean; className?: string }) {
  const { locale, setLocale, m } = useI18n();
  return (
    <Segmented
      className={className}
      label={
        label ? (
          <span className="inline-flex items-center gap-1.5">
            <Languages className="h-3.5 w-3.5" /> {m.profile.language}
          </span>
        ) : undefined
      }
      ariaLabel={m.profile.language}
      value={locale}
      options={LOCALES.map((l) => ({
        value: l,
        label: <span lang={l}>{LOCALE_INFO[l].label}</span>,
        title: LOCALE_INFO[l].label,
      }))}
      onChange={(l) => {
        setLocale(l);
        onChange?.(l);
      }}
    />
  );
}
