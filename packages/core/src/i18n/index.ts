import { en, type Messages } from "./en.js";
import { vi } from "./vi.js";

/**
 * Interface languages. To add one: copy en.ts to <code>.ts, translate every value (the
 * `Messages` type makes the compiler list anything missing), then add it to CATALOGS and
 * LOCALE_INFO below. Nothing else needs to change.
 */
export const LOCALES = ["vi", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export type { Messages };

export const DEFAULT_LOCALE: Locale = "en";

/** Cookie the web app keeps the chosen language in, so the server renders it before JS loads. */
export const LOCALE_COOKIE = "hf_locale";

export const LOCALE_INFO: Record<
  Locale,
  {
    /** Name in its own language. */ label: string;
    /** BCP 47 tag for Intl. */ tag: string;
  }
> = {
  vi: { label: "Tiếng Việt", tag: "vi-VN" },
  en: { label: "English", tag: "en-GB" },
};

const CATALOGS: Record<Locale, Messages> = { en, vi };

export function isLocale(v: unknown): v is Locale {
  return typeof v === "string" && (LOCALES as readonly string[]).includes(v);
}

/** First supported language among candidates like "vi-VN", "en-US,en;q=0.9" or a stored code. */
export function resolveLocale(...candidates: (string | null | undefined)[]): Locale {
  for (const c of candidates) {
    if (!c) continue;
    for (const part of c.split(",")) {
      const code = part.split(";")[0]!.trim().toLowerCase().split(/[-_]/)[0];
      if (isLocale(code)) return code;
    }
  }
  return DEFAULT_LOCALE;
}

export function messagesFor(locale: Locale): Messages {
  return CATALOGS[locale] ?? en;
}

/** Number and date formatting for one language. Dates are logical dates ("YYYY-MM-DD"). */
export function formatters(locale: Locale) {
  const tag = LOCALE_INFO[locale]?.tag ?? "en-GB";
  const num = new Intl.NumberFormat(tag);
  const cache = new Map<string, Intl.DateTimeFormat>();
  const dtf = (opts: Intl.DateTimeFormatOptions) => {
    const key = JSON.stringify(opts);
    let f = cache.get(key);
    if (!f) cache.set(key, (f = new Intl.DateTimeFormat(tag, { timeZone: "UTC", ...opts })));
    return f;
  };
  const asDate = (d: string | Date) => {
    if (typeof d !== "string") return d;
    if (/^\d{4}-\d{2}$/.test(d)) return new Date(`${d}-01T00:00:00Z`);
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return new Date(`${d}T00:00:00Z`);
    return new Date(d);
  };
  return {
    tag,
    number: (n: number) => num.format(n),
    /** "29 Nov" / "29 thg 11" */
    dayMonth: (d: string | Date) => dtf({ day: "numeric", month: "short" }).format(asDate(d)),
    /** "29 November 2026" / "29 tháng 11, 2026" */
    longDate: (d: string | Date) => dtf({ day: "numeric", month: "long", year: "numeric" }).format(asDate(d)),
    /** "Sat 29 Nov" / "T7, 29 thg 11" */
    weekdayDate: (d: string | Date) => dtf({ weekday: "short", day: "numeric", month: "short" }).format(asDate(d)),
    /** "Saturday" / "Thứ Bảy" */
    weekday: (d: string | Date) => dtf({ weekday: "long" }).format(asDate(d)),
    /** "Nov" / "thg 11" */
    month: (d: string | Date) => dtf({ month: "short" }).format(asDate(d)),
    /** Tightest month label for small grids: "N" in Vietnamese is "T11", English stays "Nov". */
    monthTiny: (d: string | Date) => (tag.startsWith("vi") ? `T${asDate(d).getUTCMonth() + 1}` : dtf({ month: "short" }).format(asDate(d))),
    /** "November 2026" / "tháng 11 năm 2026" */
    monthYear: (d: string | Date) => dtf({ month: "long", year: "numeric" }).format(asDate(d)),
    /** Clock time in the device's zone, e.g. "14:05". */
    time: (d: string | Date) =>
      new Intl.DateTimeFormat(tag, {
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(d)),
  };
}
export type Formatters = ReturnType<typeof formatters>;

/**
 * Server errors are written in English at the source. This maps one to the reader's language:
 * exact messages through `serverErrors`, the few with numbers through `serverErrorPatterns`.
 */
export function translateServerMessage(locale: Locale, message: string): string {
  if (locale === "en") return message;
  const m = messagesFor(locale);
  const exact = (m.serverErrors as Record<string, string>)[message];
  if (exact) return exact;
  for (const [re, fn] of m.serverErrorPatterns) {
    const hit = re.exec(message);
    if (hit) return fn(...hit.slice(1));
  }
  return message;
}
export * from "./helpers.js";
