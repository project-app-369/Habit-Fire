"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { useT } from "@/lib/i18n";
import { currentTheme, setTheme, DEFAULT_THEME, THEME_EVENT, type Theme } from "@/lib/theme";

/** One tap flips light / dark. The icon shows the theme you will get. */
export function ThemeToggle() {
  const m = useT();
  const [theme, setLocal] = useState<Theme>(DEFAULT_THEME);
  useEffect(() => {
    const sync = () => setLocal(currentTheme());
    sync();
    window.addEventListener(THEME_EVENT, sync);
    return () => window.removeEventListener(THEME_EVENT, sync);
  }, []);
  const next: Theme = theme === "dark" ? "light" : "dark";
  const label = next === "light" ? m.nav.lightTheme : m.nav.darkTheme;
  return (
    <button type="button" className="shell-action shell-icon" onClick={() => setTheme(next)} aria-label={label} title={label}>
      {next === "light" ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
    </button>
  );
}
