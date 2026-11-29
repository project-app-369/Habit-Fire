import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import * as SecureStore from "expo-secure-store";
import { formatters, isLocale, messagesFor, type Formatters, type Locale, type Messages } from "@habit-fire/core";
import { activeLocale, setActiveLocale } from "./locale";

const STORE_KEY = "habitfire.locale";

interface I18n {
  locale: Locale;
  m: Messages;
  fmt: Formatters;
  /** Switches every screen now and remembers it on this phone. Saving to the account is the caller's job. */
  setLocale: (l: Locale) => void;
}

const I18nContext = createContext<I18n | null>(null);

/** Interface language: the one saved on this phone, else the phone's own language. The account's choice wins once signed in. */
export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(activeLocale);

  useEffect(() => {
    SecureStore.getItemAsync(STORE_KEY)
      .then((saved) => {
        if (isLocale(saved)) {
          setActiveLocale(saved);
          setLocaleState(saved);
        }
      })
      .catch(() => {});
  }, []);

  const setLocale = useCallback((l: Locale) => {
    if (!isLocale(l)) return;
    setActiveLocale(l);
    setLocaleState(l);
    void SecureStore.setItemAsync(STORE_KEY, l).catch(() => {});
  }, []);

  const value = useMemo(
    () => ({
      locale,
      m: messagesFor(locale),
      fmt: formatters(locale),
      setLocale,
    }),
    [locale, setLocale],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside <I18nProvider>");
  return ctx;
}

export function useT(): Messages {
  return useI18n().m;
}
