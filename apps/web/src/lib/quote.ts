"use client";

import { useEffect, useState } from "react";
import { QUOTES, quoteForMoment, quoteText } from "@habit-fire/core";
import { useI18n } from "./i18n";

function localIsoDate(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/**
 * Today's line from the motivation pool, in the current language, picked to fit the time of day
 * (small starts in the morning, steadiness in the afternoon, kindness at night). Pass the server's
 * logical `today` when you have it (respects the user's time zone and day-reset hour); the hour
 * is read from the device after mount, so the first render shows the original motto and server
 * and client HTML match.
 */
export function useDailyQuote(today?: string | null): string {
  const { locale } = useI18n();
  const [now, setNow] = useState<{ day: string; hour: number } | null>(null);
  useEffect(() => {
    const read = () => {
      const d = new Date();
      const next = { day: localIsoDate(d), hour: d.getHours() };
      setNow((prev) => (prev && prev.day === next.day && prev.hour === next.hour ? prev : next));
    };
    read();
    const timer = window.setInterval(read, 60_000);
    document.addEventListener("visibilitychange", read);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", read);
    };
  }, []);
  if (!now) return quoteText(QUOTES[0]!, locale);
  return quoteText(quoteForMoment(today ?? now.day, now.hour), locale);
}
