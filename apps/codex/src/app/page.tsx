"use client";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
import { ProductivityToday } from "@/components/productivity/ProductivityToday";
export default function HomePage() {
  const { t: tx, localeTag } = useLocale();
  return <ProductivityToday />;
}
