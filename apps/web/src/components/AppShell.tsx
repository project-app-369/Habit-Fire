"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type TouchEvent } from "react";
import { CalendarDays, Flame, ListTodo, Repeat, ShoppingBag, User } from "lucide-react";
import { prefersReducedMotion } from "./motion";

const NAV = [
  { href: "/", label: "Today", icon: Flame },
  { href: "/habits", label: "Habits", icon: Repeat },
  { href: "/tasks", label: "Tasks", icon: ListTodo },
  { href: "/streaks", label: "Streaks", icon: CalendarDays },
  { href: "/shop", label: "Shop", icon: ShoppingBag },
  { href: "/profile", label: "Profile", icon: User },
];

const isActive = (href: string, pathname: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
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
      const target = NAV[tabIndex(pathname) + (dx < 0 ? 1 : -1)];
      if (target) router.push(target.href);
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

/** Read-only header value (e.g. Sparks balance) with the same footprint as a ShellAction. */
export function ShellStat({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <span className="shell-action shell-stat" title={label} aria-label={label}>
      {children}
    </span>
  );
}

/**
 * The same chrome on every tab: one sticky bar (logo, tab title, one action slot, and on wider
 * screens a full-width tab row underneath), plus the fixed bottom tab bar on phones.
 * The title always comes from the tab itself so every tab reads the same way.
 */
export function AppShell({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  const pathname = usePathname();
  const dir = useDirection(pathname);
  const desktop = useIndicator("desktop", pathname);
  const mobile = useIndicator("mobile", pathname);
  const swipe = useSwipeNav(pathname);
  const title = NAV[tabIndex(pathname)]?.label ?? "Habit Fire";
  // The bar only fades in on the very first load, not on every tab switch.
  const [firstMount] = useState(() => !memory.mounted);
  useEffect(() => {
    memory.mounted = true;
  }, []);

  const glide = (on: boolean) => (on ? "transition-[left,top,width] duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)]" : "");

  return (
    <div className="shell-x flex min-h-dvh w-full flex-col pb-nav">
      <div className={`${firstMount ? "animate-fade" : ""} shell-bar heat-rule sticky top-0 z-30 mb-4 bg-obsidian/90 backdrop-blur sm:mb-5`}>
        <header className="flex h-[var(--bar-h)] items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="pixel-badge flex h-10 w-10 shrink-0 items-center justify-center rounded bg-forge text-ember">
              <Flame className="animate-flicker h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase leading-none tracking-wider text-zinc-500">Habit Fire</p>
              <h1 key={title} className="animate-title font-display mt-1 truncate text-xl font-bold leading-none text-zinc-50 sm:text-2xl" style={{ ["--dir" as string]: dir }}>
                {title}
              </h1>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">{actions}</div>
        </header>

        <nav ref={desktop.container} aria-label="Main" className="relative hidden grid-cols-6 gap-1 pb-3 sm:grid">
          {desktop.box && (
            <span
              className={`absolute rounded-lg bg-ember/15 ${glide(desktop.animate)}`}
              style={{ left: desktop.box.left, top: desktop.box.top, width: desktop.box.width, height: desktop.box.height }}
              aria-hidden
            />
          )}
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = isActive(href, pathname);
            return (
              <Link
                key={href}
                href={href}
                data-active={active}
                aria-current={active ? "page" : undefined}
                className={`relative flex h-10 items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors ${
                  active ? "text-ember" : "text-zinc-400 hover:bg-forge hover:text-zinc-200"
                }`}
              >
                <Icon className={`h-[18px] w-[18px] transition-transform duration-300 ${active ? "scale-110" : ""}`} strokeWidth={active ? 2.4 : 2} />
                {label}
              </Link>
            );
          })}
        </nav>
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

      <nav
        ref={mobile.container}
        aria-label="Main"
        className="bottom-nav fixed inset-x-0 bottom-0 z-40 grid border-t border-slag bg-obsidian/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden"
      >
        {mobile.box && (
          <span
            className={`absolute h-8 rounded-full bg-ember/15 ${glide(mobile.animate)}`}
            style={{ left: mobile.box.left + mobile.box.width / 2 - 26, top: mobile.box.top + 6, width: 52 }}
            aria-hidden
          />
        )}
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = isActive(href, pathname);
          return (
            <Link
              key={href}
              href={href}
              data-active={active}
              aria-current={active ? "page" : undefined}
              onClick={active ? undefined : tapFeedback}
              className={`relative flex h-[var(--nav-item-h)] flex-col items-center justify-start gap-1 pt-2.5 text-[11px] font-medium transition-colors active:opacity-70 ${
                active ? "text-ember" : "text-zinc-500"
              }`}
            >
              <Icon className={`h-5 w-5 transition-transform duration-300 ${active ? "scale-110" : ""}`} strokeWidth={active ? 2.4 : 2} />
              {label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
