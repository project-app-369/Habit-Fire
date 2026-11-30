"use client";

import { useEffect, useState } from "react";
import { QUOTES, quoteForDate, quoteText } from "@habit-fire/core";
import { useI18n } from "./i18n";

function localIsoDate(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/**
 * Today's line from the motivation pool, in the current language. Pass the server's logical
 * `today` when you have it (respects the user's time zone and day-reset hour); without it the
 * device's date is used after mount, and the first render shows the original motto so server
 * and client HTML match.
 */
export function useDailyQuote(today?: string | null): string {
  const { locale } = useI18n();
  const [deviceDay, setDeviceDay] = useState<string | null>(null);
  useEffect(() => {
    if (!today) setDeviceDay(localIsoDate());
  }, [today]);
  const day = today ?? deviceDay;
  return quoteText(day ? quoteForDate(day) : QUOTES[0]!, locale);
}
