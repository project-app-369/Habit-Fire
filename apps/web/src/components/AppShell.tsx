"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type TouchEvent } from "react";
import { CalendarDays, Compass, LayoutGrid, ListTodo, Repeat, Settings, Target, Timer, UserRound } from "lucide-react";
import { TRAITS, traitName } from "@habit-fire/core";
import { warm } from "@/lib/cache";
import { LOCAL_DB, loadSync } from "@/local/flags";
import { useAccountLocaleSync, useT } from "@/lib/i18n";
import { prefersReducedMotion } from "./motion";
import { AppearanceSync } from "./Appearance";
import { HeaderCoins, ThemeToggle } from "./HeaderExtras";
import { useFocus } from "./focus/FocusProvider";
import { TraitIcon } from "./art/TraitIcon";
import { HABITS_PAGE_DAYS } from "./habits/useHabits";

type NavKey = "today" | "habits" | "tasks" | "focus" | "streaks" | "profile" | "rewards" | "journey" | "goal" | "settings";

type NavItem = { href: string | null; key: NavKey; icon: typeof LayoutGrid; phone?: false };

/**
 * Sidebar tabs (tablets and up), in number-key order. `phone: false` keeps a tab off the bottom bar.
 * Focus has no page of its own (`href: null`): it opens the timer, like the Pomodoro button used to.
 */
const NAV: NavItem[] = [
  { href: "/", key: "today", icon: LayoutGrid },
  { href: "/habits", key: "habits", icon: Repeat },
  { href: "/tasks", key: "tasks", icon: ListTodo },
  { href: null, key: "focus", icon: Timer },
  { href: "/journey", key: "journey", icon: Compass },
  { href: "/goal", key: "goal", icon: Target },
  // Six tabs fit a 340px phone (about 56px each); Streaks opens from Profile there.
  { href: "/streaks", key: "streaks", icon: CalendarDays, phone: false },
];
/** What each tab loads first, in tab order; warmed into the cache when the app opens. */
const WARM_PATHS = [
  "/api/state",
  "/api/habits?archived=1",
  `/api/habits/history?days=${HABITS_PAGE_DAYS}`,
  "/api/tasks?status=inbox,today,scheduled",
  "/api/projects",
  "/api/traits",
  "/api/journey",
  "/api/activity",
  "/api/profile",
];
/** Bottom bar on phones. */
const PHONE_NAV = NAV.filter((n) => n.phone !== false);

/** Pages outside the tab bar: their title, and the tab that stays highlighted. */
const SUBPAGES: Record<string, { title: NavKey; tab: string | null }> = {
  // Profile opens from the avatar in the top bar, so no tab stays lit there.
  "/profile": { title: "profile", tab: null },
  "/shop": { title: "rewards", tab: null },
  "/settings": { title: "settings", tab: null },
  // Focus history and the leaderboard sit with Streaks (focus time lives there too).
  "/focus/history": { title: "streaks", tab: "/streaks" },
  "/focus/leaderboard": { title: "streaks", tab: "/streaks" },
};

/** Sub-pages of Settings (/settings/account…) share Settings' title. */
const subOf = (pathname: string) => SUBPAGES[pathname] ?? (pathname.startsWith("/settings/") ? SUBPAGES["/settings"] : undefined);

const isActive = (href: string | null, pathname: string) => {
  if (href === null) return false;
  const sub = subOf(pathname);
  if (sub) return href === sub.tab;
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
};
const tabIndex = (pathname: string) => NAV.findIndex((n) => isActive(n.href, pathname));

type Box = { left: number; top: number; width: number; height: number };

/*
 * Every page renders its own <AppShell>, so the shell remounts on each tab switch.
 * Module-level memory survives client-side navigation and lets the new shell know
 * where the user came from: which way to slide the page, and where the nav
 * indicator was so it can glide to its new spot instead of jumping.
 */
const memory: { tab: number; boxes: Record<string, Box | undefined>; mounted: boolean } = {
  tab: -1,
  boxes: {},
  mounted: false,
};

/** Direction of travel for the page that is mounting: 1 = moving right in the tab bar, -1 = left, 0 = first load / same tab. */
function useDirection(pathname: string) {
  const [dir] = useState(() => {
    const next = tabIndex(pathname);
    const prev = memory.tab;
    return prev < 0 || next < 0 || prev === next ? 0 : next > prev ? 1 : -1;
  });
  useEffect(() => {
    memory.tab = tabIndex(pathname);
  }, [pathname]);
  return dir;
}

/** Measures the active nav link; starts from the previous tab's position and glides to the new one. */
function useIndicator(name: string, pathname: string) {
  const container = useRef<HTMLElement>(null);
  const [box, setBox] = useState<Box | undefined>(() => memory.boxes[name]);
  const [animate, setAnimate] = useState(false);

  useLayoutEffect(() => {
    const measure = () => {
      const el = container.current?.querySelector<HTMLElement>("[data-active='true']");
      const next = el && el.offsetWidth > 0 ? { left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight } : undefined;
      memory.boxes[name] = next;
      return next;
    };
    const target = measure();
    // Paint the old position first, then move on the next frame so the CSS transition runs.
    const frame = requestAnimationFrame(() => {
      setAnimate(true);
      setBox(target);
    });
    const onResize = () => {
      setAnimate(false);
      setBox(measure());
    };
    window.addEventListener("resize", onResize);
    // Fonts swapping in change label widths; re-measure once they are ready.
    document.fonts?.ready.then(onResize).catch(() => {});
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", onResize);
    };
  }, [name, pathname]);

  return { container, box, animate };
}

/** Horizontal swipe on the page body moves to the neighbouring tab (touch screens only). */
function useSwipeNav(pathname: string) {
  const router = useRouter();
  const start = useRef<{ x: number; y: number; t: number } | null>(null);

  const scrollsSideways = (el: Element | null): boolean => {
    for (let node = el; node && node !== document.body; node = node.parentElement) {
      if (node.matches("input, textarea, select, [data-no-swipe]")) return true;
      const style = getComputedStyle(node);
      if (/(auto|scroll)/.test(style.overflowX) && node.scrollWidth > node.clientWidth + 1) return true;
    }
    return false;
  };

  return {
    onTouchStart(e: TouchEvent) {
      const t = e.touches[0];
      start.current = e.touches.length === 1 && !scrollsSideways(e.target as Element) ? { x: t.clientX, y: t.clientY, t: Date.now() } : null;
    },
    onTouchEnd(e: TouchEvent) {
      const s = start.current;
      start.current = null;
      if (!s) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - s.x;
      const dy = t.clientY - s.y;
      if (Date.now() - s.t > 600 || Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 2) return;
      // Focus is a button, not a page, so swiping skips over it.
      const pages = PHONE_NAV.filter((n) => n.href !== null);
      const here = pages.findIndex((n) => isActive(n.href, pathname));
      const target = here < 0 ? undefined : pages[here + (dx < 0 ? 1 : -1)];
      if (target?.href) router.push(target.href);
    },
  };
}

function tapFeedback() {
  if (!prefersReducedMotion()) navigator.vibrate?.(8);
}

/** Header action, identical size and type on every tab. Use `primary` only for the tab's main "create" action. */
export function ShellAction({
  children,
  onClick,
  tone = "ghost",
  className = "",
  label,
}: {
  children: ReactNode;
  onClick?: () => void;
  tone?: "ghost" | "primary";
  className?: string;
  label?: string;
}) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className={`shell-action ${tone === "primary" ? "shell-action-primary" : ""} ${className}`}>
      {children}
    </button>
  );
}

/** Read-only header value (e.g. coin balance) with the same footprint as a ShellAction. */
export function ShellStat({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <span className="shell-action shell-stat" title={label} aria-label={label}>
      {children}
    </span>
  );
}

/** Desktop: number keys 1–6 jump straight to a tab (ignored while typing). */
function useTabHotkeys(openFocus: () => void) {
  const router = useRouter();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea, select, [contenteditable='true'], [role='dialog']")) return;
      const n = Number(e.key);
      const item = n >= 1 ? NAV[n - 1] : undefined;
      if (!item) return;
      if (item.href) router.push(item.href);
      else openFocus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, openFocus]);
}

/** App mark: three rising bars, one per stage of growth, in the user's accent colour. */
export function BrandMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <rect x="4" y="13" width="4" height="7" rx="1.5" fill="var(--accent)" fillOpacity=".45" />
      <rect x="10" y="9" width="4" height="11" rx="1.5" fill="var(--accent)" fillOpacity=".7" />
      <rect x="16" y="4" width="4" height="16" rx="1.5" fill="var(--accent)" />
    </svg>
  );
}

/** Foot of the sidebar: the eight traits as a quiet legend that links to the traits in Profile. */
function SidebarTraits() {
  const m = useT();
  return (
    <Link href="/profile#traits" className="sidebar-traits" aria-label={m.nav.yourTraits}>
      {TRAITS.map((t) => (
        <span key={t.key} title={traitName(m, t.key)}>
          <TraitIcon trait={t.key} size={16} />
        </span>
      ))}
    </Link>
  );
}

/**
 * The same chrome on every tab. Phones: sticky top bar (logo, tab title, one action slot) and a
 * fixed bottom tab bar. Tablets and up: a fixed sidebar on the left (icon rail on tablets, full
 * labels from 1024px) and the top bar keeps only the title and actions.
 * The title always comes from the tab itself so every tab reads the same way.
 */
export function AppShell({ children, actions, title: titleOverride }: { children: ReactNode; actions?: ReactNode; title?: ReactNode }) {
  const pathname = usePathname();
  const dir = useDirection(pathname);
  const side = useIndicator("side", pathname);
  const mobile = useIndicator("mobile", pathname);
  const swipe = useSwipeNav(pathname);
  const focus = useFocus();
  const timerOn = !!focus.timer;
  const { prepare, setSheetOpen } = focus;
  const openFocus = useCallback(() => (timerOn ? setSheetOpen(true) : prepare(null)), [timerOn, prepare, setSheetOpen]);
  useTabHotkeys(openFocus);
  const user = useAccountLocaleSync();
  const m = useT();
  const titleKey = subOf(pathname)?.title ?? NAV[tabIndex(pathname)]?.key;
  const title = titleOverride ?? (titleKey ? m.nav[titleKey] : "Habit Fire");
  // The chrome only fades in on the very first load, not on every tab switch.
  const [firstMount] = useState(() => !memory.mounted);
  useEffect(() => {
    // Opening the app: fetch the other tabs' data in the background so switching to them is instant.
    if (!memory.mounted) warm(WARM_PATHS);
    memory.mounted = true;
  }, []);
  useEffect(() => {
    // Cloud sync only starts on static-build devices that signed in before (the cloud SDK is not loaded otherwise).
    if (!LOCAL_DB) return;
    try {
      if (localStorage.getItem("hf.sync.on") === "1") void loadSync().then((s) => s.startSync()).catch(() => {});
    } catch {
      /* storage blocked: no sync */
    }
  }, []);

  const glide = (on: boolean) => (on ? "nav-glide" : "");

  return (
    <div className="app-frame">
      <AppearanceSync />
      <aside className={`${firstMount ? "animate-side-in" : ""} sidebar`} aria-label={m.nav.sidebar}>
        <Link href="/" className="sidebar-brand" aria-label={m.nav.homeToday}>
          <span className="brand-mark flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
            <BrandMark className="h-6 w-6" />
          </span>
          <span className="sidebar-label font-display text-lg font-semibold leading-tight text-zinc-50">Habit Fire</span>
        </Link>

        <nav ref={side.container} aria-label={m.nav.main} className="sidebar-nav">
          {side.box && <span className={`side-indicator ${glide(side.animate)}`} style={{ top: side.box.top, height: side.box.height }} aria-hidden />}
          {NAV.map(({ href, key, icon: Icon }, i) => {
            const active = isActive(href, pathname);
            const label = m.nav[key];
            if (!href)
              return (
                <button
                  key={key}
                  type="button"
                  onClick={openFocus}
                  data-live={timerOn}
                  aria-keyshortcuts={String(i + 1)}
                  title={`${label} (${i + 1})`}
                  className="side-link"
                >
                  <Icon className="side-icon" strokeWidth={timerOn ? 2.4 : 2} />
                  <span className="sidebar-label-rail">{label}</span>
                  <kbd className="side-kbd">{i + 1}</kbd>
                </button>
              );
            return (
              <Link
                key={href}
                href={href}
                data-active={active}
                aria-current={active ? "page" : undefined}
                aria-keyshortcuts={String(i + 1)}
                title={`${label} (${i + 1})`}
                className={`side-link ${active ? "side-link-active" : ""}`}
              >
                <Icon className="side-icon" strokeWidth={active ? 2.4 : 2} />
                <span className="sidebar-label-rail">{label}</span>
                <kbd className="side-kbd">{i + 1}</kbd>
              </Link>
            );
          })}
        </nav>

        <SidebarTraits />
      </aside>

      <div className="shell-x flex min-h-dvh w-full min-w-0 flex-col pb-nav">
        <div className={`${firstMount ? "animate-fade" : ""} shell-bar bar-rule sticky top-0 z-30 mb-4 bg-base/85 backdrop-blur-md sm:mb-6`}>
          <header className="flex h-[var(--bar-h)] items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="brand-mark flex h-10 w-10 shrink-0 items-center justify-center rounded-xl sm:hidden">
                <BrandMark className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[11px] font-medium uppercase leading-tight tracking-wider text-zinc-500">Habit Fire</p>
                <h1
                  key={typeof title === "string" ? title : pathname}
                  className="animate-title font-display mt-0.5 truncate text-lg font-bold leading-snug text-zinc-50 min-[380px]:text-xl sm:text-2xl"
                  style={{ ["--dir" as string]: dir }}
                >
                  {title}
                </h1>
              </div>
            </div>
            <div className="shell-actions flex shrink-0 items-center gap-1 sm:gap-2">
              {actions}
              <HeaderCoins />
              <ThemeToggle />
              <SettingsLink active={pathname.startsWith("/settings")} label={m.settings.open} />
              <ProfileAvatar name={user?.displayName} url={user?.avatarUrl} active={pathname === "/profile" || pathname === "/shop"} label={m.nav.openProfile} />
            </div>
          </header>
        </div>

        <main
          key={pathname}
          className="page-enter stagger flex flex-1 flex-col gap-6 sm:gap-8"
          style={{ ["--dir" as string]: dir }}
          onTouchStart={swipe.onTouchStart}
          onTouchEnd={swipe.onTouchEnd}
        >
          {children}
        </main>
      </div>

      <nav
        ref={mobile.container}
        aria-label={m.nav.main}
        className="bottom-nav fixed inset-x-0 bottom-0 z-40 grid border-t border-line bg-base/90 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur-md sm:hidden"
      >
        {mobile.box && (
          <span
            className={`mobile-indicator ${glide(mobile.animate)}`}
            style={{ left: mobile.box.left + mobile.box.width / 2 - 26, top: mobile.box.top + 4, width: 52 }}
            aria-hidden
          />
        )}
        {PHONE_NAV.map(({ href, key, icon: Icon }) => {
          const active = isActive(href, pathname);
          const label = m.nav.short[key as keyof typeof m.nav.short];
          const cls = `relative flex h-[var(--nav-item-h)] flex-col items-center justify-start gap-1 pt-2.5 text-[11px] font-medium transition-colors active:scale-95`;
          if (!href)
            return (
              <button key={key} type="button" data-live={timerOn} onClick={() => { tapFeedback(); openFocus(); }} className={`${cls} ${timerOn ? "text-accent" : "text-zinc-500"}`}>
                <Icon className={`h-5 w-5 transition-transform duration-[var(--dur-base)] ${timerOn ? "scale-110" : ""}`} strokeWidth={timerOn ? 2.4 : 2} />
                {label}
              </button>
            );
          return (
            <Link
              key={href}
              href={href}
              data-active={active}
              aria-current={active ? "page" : undefined}
              onClick={active ? undefined : tapFeedback}
              className={`${cls} ${active ? "text-accent" : "text-zinc-500"}`}
            >
              <Icon className={`h-5 w-5 transition-transform duration-[var(--dur-base)] ${active ? "scale-110" : ""}`} strokeWidth={active ? 2.4 : 2} />
              {label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

/** Initials of a display name: "Nguyễn Văn Thái" → "NT", "Thái" → "TH". */
export function initials(name: string | undefined): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "";
  const first = Array.from(words[0]!);
  const last = Array.from(words.at(-1)!);
  return (words.length > 1 ? first[0]! + last[0]! : first.slice(0, 2).join("")).toLocaleUpperCase();
}

/** Gear in the top bar, on every page: the way into Settings (language, focus breaks, trait colours, archived habits). */
function SettingsLink({ active, label }: { active: boolean; label: string }) {
  return (
    <Link
      href="/settings"
      className={`shell-action shell-icon ${active ? "text-accent" : ""}`}
      data-active={active}
      aria-current={active ? "page" : undefined}
      aria-label={label}
      title={label}
    >
      <Settings className="h-5 w-5" strokeWidth={active ? 2.4 : 2} aria-hidden />
    </Link>
  );
}

/** The account's picture in the top bar. It is the way into Profile (and sign out lives there). */
function ProfileAvatar({ name, url, active, label }: { name?: string; url?: string | null; active: boolean; label: string }) {
  const text = initials(name);
  return (
    <Link
      href="/profile"
      className="profile-avatar"
      data-active={active}
      aria-current={active ? "page" : undefined}
      aria-label={name ? `${label}: ${name}` : label}
      title={name ?? label}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- a data: URL or an account picture, not a site asset
        <img src={url} alt="" className="h-full w-full rounded-full object-cover" referrerPolicy="no-referrer" />
      ) : (
        text || <UserRound className="h-5 w-5" strokeWidth={2.2} aria-hidden />
      )}
    </Link>
  );
}
