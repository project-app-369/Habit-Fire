"use client";

import { useEffect } from "react";
import { TRAIT_KEYS, patternSvg } from "@habit-fire/core";
import { DATA_CHANGED_EVENT } from "@/lib/dataEvents";
import { api, type AppearanceData } from "@/lib/api";
import { THEME_COLOR, THEME_EVENT, currentTheme } from "@/lib/theme";
import { themedColor } from "@/lib/palette";

const CACHE_KEY = "hf.appearance";
export const APPEARANCE_REFRESH_EVENT = "hf:appearance-refresh";
/** Fired when the coin balance (sent with the appearance) changes. */
export const COINS_EVENT = "hf:coins";

type Look = Pick<AppearanceData, "stops" | "accent" | "intensity" | "pattern"> & { traitColors?: Record<string, string> };
let last: Look | null = null;
let coins: number | null = null;
/** Latest known coin balance, or null before the first load. */
export const lastCoins = () => coins;

/** Ask the shell to re-read the user's trait colours (e.g. after a completion). */
export function refreshAppearance() {
  window.dispatchEvent(new Event(APPEARANCE_REFRESH_EVENT));
}

/**
 * The user's own trait colours (Settings) replace the built-in --t-<key> variables on <html>, so
 * every icon, chip, chart and title drawn in a trait's colour follows the choice. A trait without
 * a pick drops the override and falls back to the theme's built-in shade.
 */
export function applyTraitColors(colors: Record<string, string> | undefined) {
  const root = document.documentElement.style;
  for (const key of TRAIT_KEYS) {
    const hex = colors?.[key];
    if (hex) root.setProperty(`--t-${key}`, themedColor(hex));
    else root.removeProperty(`--t-${key}`);
  }
}

/**
 * Writes the user's trait colours into CSS variables. The variables are registered with
 * @property in globals.css, so the background and accent glide over a few seconds when
 * the dominant traits shift instead of snapping.
 */
export function applyAppearance(a: Look) {
  last = a;
  applyTraitColors(a.traitColors);
  const root = document.documentElement.style;
  const stops = a.stops.length > 0 ? a.stops : [];
  const pick = (i: number) => stops[i] ?? stops[0];
  const k = a.intensity;
  // Trait colours go in as theme variables (--t-<key>), so light and dark each get their own readable shade.
  const color = (i: number, fallback: string) => (pick(i) ? `var(--t-${pick(i)!.trait})` : fallback);
  const weight = (i: number) => stops[i]?.weight ?? (stops.length ? 0.15 : 0.3);
  root.setProperty("--accent", stops[0] ? `var(--t-${stops[0].trait})` : "var(--t-neutral)");
  root.setProperty("--trait-a", color(0, "#8b93ff"));
  root.setProperty("--trait-b", color(1, "#5eead4"));
  root.setProperty("--trait-c", color(2, color(1, "#f0abfc")));
  root.setProperty("--mix-a", `${(5 + 17 * weight(0) * k).toFixed(1)}%`);
  root.setProperty("--mix-b", `${(3 + 15 * weight(1) * k).toFixed(1)}%`);
  root.setProperty("--mix-c", `${(2 + 13 * weight(2) * k).toFixed(1)}%`);
  const theme = currentTheme();
  const svg = patternSvg(a.pattern, theme === "light" ? "#000000" : "#ffffff");
  root.setProperty("--pattern", svg ? `url("data:image/svg+xml,${encodeURIComponent(svg)}")` : "none");
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLOR[theme]);
}

export function AppearanceSync() {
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
          if (typeof a.coins === "number" && a.coins !== coins) {
            coins = a.coins;
            window.dispatchEvent(new Event(COINS_EVENT));
          }
          try {
            localStorage.setItem(CACHE_KEY, JSON.stringify(a));
          } catch {
            /* ignore */
          }
        })
        .catch(() => {});
    // The pattern is drawn in the theme's ink, so redraw it when the theme flips.
    const retint = () => last && applyAppearance(last);
    void load();
    window.addEventListener(APPEARANCE_REFRESH_EVENT, load);
    window.addEventListener(DATA_CHANGED_EVENT, load);
    window.addEventListener(THEME_EVENT, retint);
    return () => {
      alive = false;
      window.removeEventListener(APPEARANCE_REFRESH_EVENT, load);
      window.removeEventListener(DATA_CHANGED_EVENT, load);
      window.removeEventListener(THEME_EVENT, retint);
    };
  }, []);
  return null;
}
