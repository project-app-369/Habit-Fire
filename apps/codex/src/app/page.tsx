"use client";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
import { TodayHub } from "@/components/TodayHub";
export default function HomePage() {
  const { t: tx, localeTag } = useLocale();
  return <TodayHub />;
}
