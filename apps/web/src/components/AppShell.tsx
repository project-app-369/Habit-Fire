"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type TouchEvent } from "react";
import { CalendarDays, House, ListTodo, Mountain, Settings, Target, Timer, UserRound } from "lucide-react";
import { useAccountLocaleSync, useT } from "@/lib/i18n";
import { warm } from "@/lib/cache";
import { useTraitColors } from "@/lib/traitColors";
import { LOCAL_DB, loadSync } from "@/local/flags";
import { prefersReducedMotion } from "./motion";
import { ThemeToggle } from "./ThemeToggle";

type NavKey = "today" | "habits" | "focus" | "tasks" | "journey" | "goal";

/** The six tabs, on every screen size: a floating pill at the bottom, icons only. */
const NAV: { href: string; key: NavKey; icon: typeof House }[] = [
  { href: "/", key: "today", icon: House },
  { href: "/habits", key: "habits", icon: CalendarDays },
  { href: "/focus", key: "focus", icon: Timer },
  { href: "/tasks", key: "tasks", icon: ListTodo },
  { href: "/journey", key: "journey", icon: Mountain },
  { href: "/goal", key: "goal", icon: Target },
];

/** What each tab loads first, in tab order; warmed into the cache when the app opens. */
const WARM_PATHS = () => [
  "/api/state",
  "/api/mood",
  "/api/habits?archived=1",
  `/api/history?year=${new Date().getFullYear()}`,
  "/api/focus",
  "/api/tasks?status=inbox,today,scheduled",
  "/api/projects",
  "/api/journey",
  // Profile's trait radar.
  "/api/traits",
];

/** Pages outside the tab bar keep no tab lit; their title comes from the general nav labels. */
const SUBPAGES: Record<string, "profile" | "settings" | "rewards" | "streaks" | "traits"> = {
  "/profile": "profile",
  "/settings": "settings",
  "/shop": "rewards",
  "/streaks": "streaks",
  "/traits": "traits",
};
/** Sub-pages of Settings (/settings/account…) share Settings' title. */
const subOf = (pathname: string) => SUBPAGES[pathname] ?? (pathname.startsWith("/settings/") ? SUBPAGES["/settings"] : undefined);

const isActive = (href: string, pathname: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
const tabIndex = (pathname: string) => NAV.findIndex((n) => isActive(n.href, pathname));

type Box = { left: number; width: number };

/*
 * Every page renders its own <AppShell>, so the shell remounts on each tab switch. Module-level
 * memory survives client-side navigation: which way to slide the page, and where the nav
 * highlight was so it can glide to its new spot instead of jumping.
 */
const memory: { tab: number; box?: Box; mounted: boolean } = { tab: -1, mounted: false };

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

/** Soft plate behind the active tab; starts where the previous tab was and glides over. */
function useIndicator(pathname: string) {
  const container = useRef<HTMLElement>(null);
  const [box, setBox] = useState<Box | undefined>(() => memory.box);
  const [animate, setAnimate] = useState(false);

  useLayoutEffect(() => {
    const measure = () => {
      const el = container.current?.querySelector<HTMLElement>("[data-active='true']");
      const next = el && el.offsetWidth > 0 ? { left: el.offsetLeft, width: el.offsetWidth } : undefined;
      memory.box = next;
      return next;
    };
    const target = measure();
    const frame = requestAnimationFrame(() => {
      setAnimate(true);
      setBox(target);
    });
    const onResize = () => {
      setAnimate(false);
      setBox(measure());
    };
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", onResize);
    };
  }, [pathname]);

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
      const here = tabIndex(pathname);
      const target = here < 0 ? undefined : NAV[here + (dx < 0 ? 1 : -1)];
      if (target) router.push(target.href);
    },
  };
}

function tapFeedback() {
  if (!prefersReducedMotion()) navigator.vibrate?.(8);
}

/** Header action, identical size on every tab. Use `primary` only for the tab's main "create" action. */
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

/** Read-only header value with the same footprint as a ShellAction. */
export function ShellStat({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <span className="shell-action shell-stat" title={label} aria-label={label}>
      {children}
    </span>
  );
}

/** Desktop: number keys 1–6 jump straight to a tab (ignored while typing). */
function useTabHotkeys() {
  const router = useRouter();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea, select, [contenteditable='true'], [role='dialog']")) return;
      const n = Number(e.key);
      if (n >= 1 && n <= NAV.length) router.push(NAV[n - 1]!.href);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);
}

/** App mark: three rising bars in the accent colour. */
export function BrandMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <rect x="4" y="13" width="4" height="7" rx="1.5" fill="var(--accent)" fillOpacity=".45" />
      <rect x="10" y="9" width="4" height="11" rx="1.5" fill="var(--accent)" fillOpacity=".7" />
      <rect x="16" y="4" width="4" height="16" rx="1.5" fill="var(--accent)" />
    </svg>
  );
}

/**
 * The same light chrome on every tab: a slim top bar (title, actions, avatar) and a floating
 * pill of five icons at the bottom, on phones and desktop alike. `title` overrides the tab name.
 */
export function AppShell({ children, actions, title: titleOverride }: { children: ReactNode; actions?: ReactNode; title?: ReactNode }) {
  const pathname = usePathname();
  const dir = useDirection(pathname);
  const nav = useIndicator(pathname);
  const swipe = useSwipeNav(pathname);
  useTabHotkeys();
  const user = useAccountLocaleSync();
  useTraitColors(user?.traitColors);
  const m = useT();
  const sub = subOf(pathname);
  const tab = NAV[tabIndex(pathname)];
  const title = titleOverride ?? (sub ? m.nav[sub] : tab ? m.lite.nav[tab.key] : "Habit Fire");
  const [firstMount] = useState(() => !memory.mounted);
  useEffect(() => {
    // Opening the app: fetch the other tabs' data in the background so switching to them is instant.
    if (!memory.mounted) warm(WARM_PATHS());
    memory.mounted = true;
  }, []);
  useEffect(() => {
    // Cloud sync only starts on devices that signed in before (the Firebase SDK is not loaded otherwise).
    if (!LOCAL_DB) return;
    try {
      if (localStorage.getItem("hf.sync.on") === "1") void loadSync().then((s) => s.startSync()).catch(() => {});
    } catch {
      /* storage blocked: no sync */
    }
  }, []);

  return (
    <div className="app-frame">
      <div className="shell-x mx-auto flex min-h-dvh w-full max-w-[var(--frame-max)] min-w-0 flex-col pb-nav">
        <div className={`${firstMount ? "animate-fade" : ""} shell-bar sticky top-0 z-30 mb-3 bg-base/85 backdrop-blur-md sm:mb-5`}>
          <header className="flex h-[var(--bar-h)] items-center justify-between gap-3">
            <h1
              key={typeof title === "string" ? title : pathname}
              className="animate-title font-display min-w-0 truncate text-2xl font-bold leading-snug text-zinc-50"
              style={{ ["--dir" as string]: dir }}
            >
              {title}
            </h1>
            <div className="flex shrink-0 items-center gap-2">
              {actions}
              <ThemeToggle />
              <SettingsLink active={pathname.startsWith("/settings")} label={m.settings.open} />
              <ProfileAvatar name={user?.displayName} url={user?.avatarUrl} active={pathname === "/profile"} label={m.nav.openProfile} />
            </div>
          </header>
        </div>

        <main
          key={pathname}
          className="page-enter stagger flex flex-1 flex-col gap-4 sm:gap-5"
          style={{ ["--dir" as string]: dir }}
          onTouchStart={swipe.onTouchStart}
          onTouchEnd={swipe.onTouchEnd}
        >
          {children}
        </main>
      </div>

      <nav ref={nav.container} aria-label={m.nav.main} className="pill-nav">
        {nav.box && <span className={`pill-indicator ${nav.animate ? "nav-glide" : ""}`} style={{ left: nav.box.left, width: nav.box.width }} aria-hidden />}
        {NAV.map(({ href, key, icon: Icon }, i) => {
          const active = isActive(href, pathname);
          const label = m.lite.nav[key];
          return (
            <Link
              key={href}
              href={href}
              data-active={active}
              aria-current={active ? "page" : undefined}
              aria-label={label}
              aria-keyshortcuts={String(i + 1)}
              title={label}
              onClick={active ? undefined : tapFeedback}
              className="pill-link"
            >
              <Icon className="h-[22px] w-[22px]" strokeWidth={active ? 2.4 : 2} />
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

/** Gear in the top bar, on every page: the way into Settings (language, breaks, trait colours, archived habits, data). */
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

/** The account's picture in the top bar: the way into Profile. */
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
