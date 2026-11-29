import { messagesFor, resolveLocale, type Locale, type Messages } from "@habit-fire/core";

/**
 * The language the app is showing right now, readable outside React (API headers, scheduled notifications).
 * I18nProvider keeps it in sync.
 */
let active: Locale = resolveLocale(deviceLocale());

/** The phone's language, e.g. "vi-VN". Hermes exposes it through Intl. */
export function deviceLocale(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale;
  } catch {
    return undefined;
  }
}

export function activeLocale(): Locale {
  return active;
}

export function activeMessages(): Messages {
  return messagesFor(active);
}

export function setActiveLocale(locale: Locale) {
  active = locale;
}
