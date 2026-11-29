"use client";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
import { useEffect } from "react";
import { patternSvg } from "@habit-fire/core";
import { api, type AppearanceData } from "@/lib/api";
const CACHE_KEY = "ascend.appearance";
/** CSS variables of the last theme, read by the inline script in layout.tsx before first paint. */
export const THEME_VARS_KEY = "ascend.theme.vars";
const THEME_VARS = [
  "--accent",
  "--trait-a",
  "--trait-b",
  "--trait-c",
  "--mix-a",
  "--mix-b",
  "--mix-c",
] as const;
export const APPEARANCE_REFRESH_EVENT = "ascend:appearance-refresh";
/** Ask the shell to re-read the user's trait colours (e.g. after a completion). */
export function refreshAppearance() {
  window.dispatchEvent(new Event(APPEARANCE_REFRESH_EVENT));
}
/**
 * Writes the user's trait colours into CSS variables. The variables are registered with
 * @property in globals.css, so the background and accent glide over a few seconds when
 * the dominant traits shift instead of snapping.
 */
export function applyAppearance(
  a: Pick<AppearanceData, "stops" | "accent" | "intensity" | "pattern">,
) {
  const root = document.documentElement.style;
  const stops = a.stops.length > 0 ? a.stops : [];
  const k = a.intensity;
  const weight = (i: number) => stops[i]?.weight ?? (stops.length ? 0.15 : 0.3);
  root.setProperty("--accent", a.accent);
  root.setProperty("--trait-a", stops[0]?.color ?? a.accent);
  root.setProperty("--trait-b", stops[1]?.color ?? a.accent);
  root.setProperty("--trait-c", stops[2]?.color ?? a.accent);
  root.setProperty("--mix-a", `${(5 + 17 * weight(0) * k).toFixed(1)}%`);
  root.setProperty("--mix-b", `${(3 + 15 * weight(1) * k).toFixed(1)}%`);
  root.setProperty("--mix-c", `${(2 + 13 * weight(2) * k).toFixed(1)}%`);
  const svg = patternSvg(a.pattern, "#ffffff");
  root.setProperty(
    "--pattern",
    svg ? `url("data:image/svg+xml,${encodeURIComponent(svg)}")` : "none",
  );
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", a.accent);
  try {
    localStorage.setItem(
      THEME_VARS_KEY,
      JSON.stringify(
        Object.fromEntries(THEME_VARS.map((k) => [k, root.getPropertyValue(k)])),
      ),
    );
  } catch {
    /* storage blocked: the theme still applies, it just glides in next visit */
  }
}
export function AppearanceSync() {
  const { t: tx, localeTag } = useLocale();
  useEffect(() => {
    let alive = true;
    try {
      const cached = localStorage.getItem(CACHE_KEY);
      if (cached) applyAppearance(JSON.parse(cached) as AppearanceData);
    } catch {
      /* storage blocked: start from the neutral theme */
    }
    const load = () =>
      api<AppearanceData>("/api/appearance")
        .then((a) => {
          if (!alive) return;
          applyAppearance(a);
          try {
            localStorage.setItem(CACHE_KEY, JSON.stringify(a));
          } catch {
            /* ignore */
          }
        })
        .catch(() => {});
    void load();
    window.addEventListener(APPEARANCE_REFRESH_EVENT, load);
    return () => {
      alive = false;
      window.removeEventListener(APPEARANCE_REFRESH_EVENT, load);
    };
  }, []);
  return null;
}
