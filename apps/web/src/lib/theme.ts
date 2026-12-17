/** Light / dark theme. The choice lives in a cookie so the server renders the right colours on first paint. */
export type Theme = "dark" | "light";
export const THEME_COOKIE = "hf_theme";
/** This edition starts light until the person picks otherwise. */
export const DEFAULT_THEME: Theme = "light";
export const THEME_COLOR: Record<Theme, string> = { dark: "#0e1116", light: "#f6f7f9" };
export const THEME_EVENT = "hf:theme";

export const isTheme = (v: unknown): v is Theme => v === "dark" || v === "light";

export function currentTheme(): Theme {
  const t = document.documentElement.dataset.theme;
  return isTheme(t) ? t : DEFAULT_THEME;
}

/**
 * Switches theme. With `from` (the tapped point) and View Transitions support, the new theme
 * spreads out in a circle from there; otherwise it changes at once.
 */
export function setTheme(theme: Theme, from?: { x: number; y: number }) {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (from && doc.startViewTransition && !reduce) {
    const root = document.documentElement;
    const r = Math.hypot(Math.max(from.x, innerWidth - from.x), Math.max(from.y, innerHeight - from.y));
    root.style.setProperty("--vt-x", `${from.x}px`);
    root.style.setProperty("--vt-y", `${from.y}px`);
    root.style.setProperty("--vt-r", `${r}px`);
    doc.startViewTransition(() => applyTheme(theme));
    return;
  }
  applyTheme(theme);
}

function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=31536000; samesite=lax`;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLOR[theme]);
  window.dispatchEvent(new Event(THEME_EVENT));
}
