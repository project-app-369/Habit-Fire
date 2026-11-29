import "server-only";
import { cookies, headers } from "next/headers";
import type { NextResponse } from "next/server";
import { LOCALE_COOKIE, isLocale, resolveLocale, type Locale } from "@habit-fire/core";

/** Language for this request: the saved choice (cookie), else the browser's Accept-Language. */
export async function requestLocale(): Promise<Locale> {
  const [c, h] = await Promise.all([cookies(), headers()]);
  return resolveLocale(c.get(LOCALE_COOKIE)?.value, h.get("accept-language"));
}

/** Remembers an account's language in a cookie so pages render in it before any JS runs. */
export function setLocaleCookie(res: NextResponse, locale: string | null | undefined) {
  if (isLocale(locale)) {
    res.cookies.set(LOCALE_COOKIE, locale, {
      path: "/",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
}
