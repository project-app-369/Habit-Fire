"use client";

import { useEffect, useLayoutEffect } from "react";
import { TRAIT_KEYS } from "@habit-fire/core";
import { themedColor } from "./palette";

const STORE = "hf.traitColors";
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * The user's own trait colours (Settings) replace the built-in --t-<key> variables on <html>, so
 * every icon, chip, chart and title drawn in a trait's colour follows the choice. A trait without
 * a pick drops the override and falls back to the theme's built-in shade. Kept in localStorage too,
 * so the next visit paints in the chosen colours before the account loads.
 */
export function applyTraitColors(colors: Record<string, string> | undefined | null) {
  const root = document.documentElement.style;
  for (const key of TRAIT_KEYS) {
    const hex = colors?.[key];
    if (hex) root.setProperty(`--t-${key}`, themedColor(hex));
    else root.removeProperty(`--t-${key}`);
  }
  try {
    if (colors && Object.keys(colors).length) localStorage.setItem(STORE, JSON.stringify(colors));
    else localStorage.removeItem(STORE);
  } catch {
    /* storage blocked: colours still apply for this visit */
  }
}

/** Paints the remembered colours before first paint, then follows the account's saved ones. */
export function useTraitColors(colors: Record<string, string> | undefined) {
  useIsoLayoutEffect(() => {
    try {
      const saved = localStorage.getItem(STORE);
      if (saved) applyTraitColors(JSON.parse(saved) as Record<string, string>);
    } catch {
      /* ignore */
    }
  }, []);
  useEffect(() => {
    if (colors) applyTraitColors(colors);
  }, [colors]);
}
