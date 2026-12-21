"use client";

import { useEffect } from "react";
import { patternSvg } from "@habit-fire/core";
import { DATA_CHANGED_EVENT } from "@/lib/dataEvents";
import { api, type AppearanceData } from "@/lib/api";

const CACHE_KEY = "hf.appearance";
export const APPEARANCE_REFRESH_EVENT = "hf:appearance-refresh";

/** Ask the shell to re-read the user's trait colours (e.g. after a completion). */
export function refreshAppearance() {
  window.dispatchEvent(new Event(APPEARANCE_REFRESH_EVENT));
}

/**
 * Writes the user's trait colours into CSS variables. The variables are registered with
 * @property in globals.css, so the background and accent glide over a few seconds when
 * the dominant traits shift instead of snapping.
 */
export function applyAppearance(a: Pick<AppearanceData, "stops" | "accent" | "intensity" | "pattern">) {
  const root = document.documentElement.style;
  const stops = a.stops.length > 0 ? a.stops : [];
  const pick = (i: number) => stops[i] ?? stops[0];
  const k = a.intensity;
  const color = (i: number, fallback: string) => pick(i)?.color ?? fallback;
  const weight = (i: number) => stops[i]?.weight ?? (stops.length ? 0.15 : 0.3);
  root.setProperty("--accent", a.accent);
  root.setProperty("--trait-a", color(0, "#8b93ff"));
  root.setProperty("--trait-b", color(1, "#5eead4"));
  root.setProperty("--trait-c", color(2, color(1, "#f0abfc")));
  root.setProperty("--mix-a", `${(5 + 17 * weight(0) * k).toFixed(1)}%`);
  root.setProperty("--mix-b", `${(3 + 15 * weight(1) * k).toFixed(1)}%`);
  root.setProperty("--mix-c", `${(2 + 13 * weight(2) * k).toFixed(1)}%`);
  const svg = patternSvg(a.pattern, "#ffffff");
  root.setProperty("--pattern", svg ? `url("data:image/svg+xml,${encodeURIComponent(svg)}")` : "none");
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", "#f6f7f9");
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
          try {
            localStorage.setItem(CACHE_KEY, JSON.stringify(a));
          } catch {
            /* ignore */
          }
        })
        .catch(() => {});
    void load();
    window.addEventListener(APPEARANCE_REFRESH_EVENT, load);
    window.addEventListener(DATA_CHANGED_EVENT, load);
    return () => {
      alive = false;
      window.removeEventListener(APPEARANCE_REFRESH_EVENT, load);
      window.removeEventListener(DATA_CHANGED_EVENT, load);
    };
  }, []);
  return null;
}
