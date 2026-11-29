"use client";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
import { useEffect } from "react";
/** Registers the offline service worker in production builds. */
export function ServiceWorker() {
  const { t: tx, localeTag } = useLocale();
  useEffect(() => {
    if (
      process.env.NODE_ENV !== "production" ||
      !("serviceWorker" in navigator)
    )
      return;
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
