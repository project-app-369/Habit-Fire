"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { translate, type Locale, type Parameters } from "@/lib/i18n/catalog";

const LocaleContext = createContext({
  locale: "vi" as Locale,
  localeTag: "vi-VN",
  t: (text: string, params?: Parameters) => translate(text, "vi", params),
  setLocale: (_locale: Locale) => {},
});

export function LocaleProvider({
  children,
  initialLocale = "vi",
}: {
  children: ReactNode;
  initialLocale?: Locale;
}) {
  const [locale, setLanguage] = useState<Locale>(initialLocale);
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  const value = useMemo(
    () => ({
      locale,
      localeTag: locale === "vi" ? "vi-VN" : "en-US",
      t: (text: string, params?: Parameters) => translate(text, locale, params),
      setLocale: (next: Locale) => {
        setLanguage(next);
        document.cookie = `ascend_locale=${next}; Path=/; Max-Age=31536000; SameSite=Lax`;
        try {
          localStorage.setItem("ascend.locale", next);
        } catch {
          /* The session still changes language when storage is blocked. */
        }
      },
    }),
    [locale],
  );
  return (
    <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
  );
}

export function useLocale() {
  return useContext(LocaleContext);
}
export function LocaleText({ text }: { text: ReactNode }) {
  const { t } = useLocale();
  return typeof text === "string"
    ? t(text)
    : Array.isArray(text)
      ? text.map((item) => (typeof item === "string" ? t(item) : item))
      : text;
}

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { locale, setLocale, t } = useLocale();
  return (
    <label
      className={
        compact ? "locale-switch locale-switch-compact" : "journey-field"
      }
    >
      <span className={compact ? "sr-only" : ""}>{t("Language")}</span>
      <select
        value={locale}
        onChange={(e) => setLocale(e.target.value as Locale)}
        aria-label={t("Language")}
        title={t("Language")}
        className={compact ? "" : "input"}
      >
        <option value="vi">{compact ? "VI" : "Tiếng Việt"}</option>
        <option value="en">{compact ? "EN" : "English"}</option>
      </select>
    </label>
  );
}
