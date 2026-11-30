"use client";
import Link from "next/link";
import { Coins, Moon, Sun, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { useLocale } from "./i18n/LocaleProvider";
import { APPEARANCE_REFRESH_EVENT } from "./Appearance";
import { FOCUS_LOGGED_EVENT } from "./focus/FocusProvider";
import { api } from "@/lib/api";
import { REWARD_BALANCE_EVENT, isRewardBalance } from "@/lib/reward-events";

const THEME_KEY = "ascend.color-mode";
type Mode = "light" | "dark";
function currentMode(): Mode {
  return document.documentElement.dataset.theme === "light"
    ? "light"
    : document.documentElement.dataset.theme === "dark"
      ? "dark"
      : document.documentElement.classList.contains("codex2")
        ? "light"
        : "dark";
}
export function ThemeToggle() {
  const { localeTag } = useLocale();
  const [mode, setMode] = useState<Mode | null>(null);
  useEffect(() => {
    setMode(currentMode());
  }, []);
  const vi = localeTag.startsWith("vi");
  const label =
    mode === "dark"
      ? vi
        ? "Chuyển giao diện sáng"
        : "Switch to light theme"
      : vi
        ? "Chuyển giao diện tối"
        : "Switch to dark theme";
  return (
    <button
      type="button"
      className="header-theme"
      aria-label={label}
      title={label}
      onClick={() => {
        const next = currentMode() === "dark" ? "light" : "dark";
        document.documentElement.dataset.theme = next;
        setMode(next);
        try {
          localStorage.setItem(THEME_KEY, next);
        } catch {}
      }}
    >
      {mode === "dark" ? (
        <Sun size={20} aria-hidden />
      ) : (
        <Moon size={20} aria-hidden />
      )}
    </button>
  );
}
export function HeaderRewards() {
  const { t, localeTag } = useLocale();
  const [balance, setBalance] = useState<{
    coins: number;
    totalXp: number;
  } | null>(null);
  useEffect(() => {
    let alive = true,
      request = 0;
    const load = () => {
      const version = ++request;
      void api<{ coins: number; totalXp: number }>("/api/rewards")
        .then((value) => {
          if (alive && version === request) setBalance(value);
        })
        .catch(() => {});
    };
    const acceptBalance = (event: Event) => {
      const value = (event as CustomEvent<unknown>).detail;
      if (alive && isRewardBalance(value)) {
        request++;
        setBalance(value);
      }
    };
    load();
    window.addEventListener(REWARD_BALANCE_EVENT, acceptBalance);
    window.addEventListener(APPEARANCE_REFRESH_EVENT, load);
    window.addEventListener(FOCUS_LOGGED_EVENT, load);
    window.addEventListener("focus", load);
    return () => {
      alive = false;
      window.removeEventListener(REWARD_BALANCE_EVENT, acceptBalance);
      window.removeEventListener(APPEARANCE_REFRESH_EVENT, load);
      window.removeEventListener(FOCUS_LOGGED_EVENT, load);
      window.removeEventListener("focus", load);
    };
  }, []);
  const short = new Intl.NumberFormat(localeTag, {
    notation: "compact",
    maximumFractionDigits: 1,
  });
  const label = balance
    ? `${t("Coins")}: ${balance.coins.toLocaleString(localeTag)} · ${balance.totalXp.toLocaleString(localeTag)} XP`
    : t("Rewards");
  return (
    <Link
      href="/shop"
      className="header-rewards"
      aria-label={label}
      title={label}
    >
      <span className="header-balance-value header-coins">
        <Coins size={13} aria-hidden />
        <span>{balance ? short.format(balance.coins) : "—"}</span>
      </span>
      <span className="header-balance-value header-xp">
        <Sparkles size={12} aria-hidden />
        <span>{balance ? short.format(balance.totalXp) : "—"} XP</span>
      </span>
    </Link>
  );
}
