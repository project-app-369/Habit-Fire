"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { LOCALE_COOKIE, formatters, isLocale, messagesFor, resolveLocale, type Formatters, type Locale, type Messages } from "@habit-fire/core";
import { LOCAL_DB } from "@/local/flags";

interface I18n {
  locale: Locale;
  m: Messages;
  fmt: Formatters;
  /** Switches the interface now and remembers it on this device. Saving to the account is the caller's job. */
  setLocale: (l: Locale) => void;
}

const I18nContext = createContext<I18n | null>(null);

function writeCookie(locale: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
}

/**
 * Holds the interface language. The server picks the first value (saved cookie, else the
 * browser's Accept-Language) so the first paint is already in the right language.
 */
export function I18nProvider({ initialLocale, children }: { initialLocale: Locale; children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);

  const setLocale = useCallback((l: Locale) => {
    if (!isLocale(l)) return;
    writeCookie(l);
    document.documentElement.lang = l;
    setLocaleState(l);
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  // Static (GitHub Pages) build: pages were prerendered in one language; follow this device's choice.
  useEffect(() => {
    if (!LOCAL_DB) return;
    const saved = document.cookie.match(new RegExp(`(?:^|;\\s*)${LOCALE_COOKIE}=([^;]+)`))?.[1];
    const l = resolveLocale(saved, navigator.languages?.join(",") || navigator.language);
    if (l !== initialLocale) setLocaleState(l);
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

/** Shorthand for the message catalog of the current language. */
export function useT(): Messages {
  return useI18n().m;
}

export interface AccountUser {
  displayName: string;
  locale?: string | null;
  /** Own colour per trait, picked in Settings. */
  traitColors?: Record<string, string>;
  /** Profile picture (account picture or one picked on Profile); null = initials. */
  avatarUrl?: string | null;
}

let account: AccountUser | null = null;
let accountRequest: Promise<AccountUser | null> | null = null;

function loadAccount(): Promise<AccountUser | null> {
  accountRequest ??= fetch("/api/me", {
    credentials: "same-origin",
    cache: "no-store",
  })
    .then((r) => (r.ok ? r.json() : null))
    .then((d: { user?: AccountUser } | null) => (account = d?.user ?? null))
    .catch(() => null);
  return accountRequest;
}

/** Call after the account changes (e.g. the name was edited) so the header picks it up. */
export function setAccountUser(user: AccountUser) {
  account = user;
  accountRequest = Promise.resolve(user);
  listeners.forEach((l) => l(user));
}
const listeners = new Set<(u: AccountUser) => void>();

/**
 * The signed-in user, fetched once per page load and shared by every shell. If the account's
 * saved language differs from this device's (it was changed on another device), follow the account.
 */
export function useAccountLocaleSync(): AccountUser | null {
  const { locale, setLocale } = useI18n();
  const [user, setUser] = useState<AccountUser | null>(account);
  useEffect(() => {
    let live = true;
    const first = !account;
    loadAccount().then((u) => {
      if (!live || !u) return;
      setUser(u);
      if (first && isLocale(u.locale) && u.locale !== locale) setLocale(u.locale);
    });
    listeners.add(setUser);
    return () => {
      live = false;
      listeners.delete(setUser);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return user;
}
