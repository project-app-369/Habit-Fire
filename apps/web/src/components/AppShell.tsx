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

type Box = { left: number; width: number };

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
      const next = el && el.offsetWidth > 0 ? { left: el.offsetLeft, width: el.offsetWidth } : undefined;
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

export function AppShell({ children, title, actions }: { children: ReactNode; title: string; actions?: ReactNode }) {
  const pathname = usePathname();
  const dir = useDirection(pathname);
  const desktop = useIndicator("desktop", pathname);
  const mobile = useIndicator("mobile", pathname);
  const swipe = useSwipeNav(pathname);
  // The header only fades in on the very first load, not on every tab switch.
  const [firstMount] = useState(() => !memory.mounted);
  useEffect(() => {
    memory.mounted = true;
  }, []);

  const glide = (on: boolean) => (on ? "transition-[left,width] duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)]" : "");

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col px-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:pb-8 sm:pt-6">
      <header
        className={`${firstMount ? "animate-fade" : ""} sticky top-0 z-30 -mx-4 mb-4 flex items-center justify-between gap-3 border-b border-slag bg-obsidian/90 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur sm:static sm:mx-0 sm:mb-5 sm:bg-transparent sm:px-0 sm:pb-4 sm:pt-0 sm:backdrop-blur-none`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <div className="pixel-badge flex h-9 w-9 shrink-0 items-center justify-center rounded bg-forge text-ember sm:h-10 sm:w-10">
            <Flame className="animate-flicker h-5 w-5 sm:h-6 sm:w-6" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-wider text-zinc-500 sm:text-xs">Habit Fire</p>
            <h1 key={title} className="animate-title truncate text-lg font-bold tracking-tight text-zinc-100 sm:text-xl" style={{ ["--dir" as string]: dir }}>
              {title}
            </h1>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">{actions}</div>
      </header>

      <nav ref={desktop.container} aria-label="Main" className="relative mb-5 hidden gap-1 sm:flex">
        {desktop.box && (
          <span
            className={`absolute inset-y-0 rounded-lg bg-forge ${glide(desktop.animate)}`}
            style={{ left: desktop.box.left, width: desktop.box.width }}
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
              className={`relative flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                active ? "text-ember" : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Icon className="h-4 w-4" /> {label}
            </Link>
          );
        })}
      </nav>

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
        className="fixed inset-x-0 bottom-0 z-40 flex border-t border-slag bg-obsidian/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden"
      >
        {mobile.box && (
          <span
            className={`absolute top-1.5 h-8 rounded-full bg-ember/15 ${glide(mobile.animate)}`}
            style={{ left: mobile.box.left + mobile.box.width / 2 - 26, width: 52 }}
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
              className={`relative flex min-h-14 flex-1 flex-col items-center justify-center gap-1 pb-1.5 pt-2 text-[11px] font-medium transition-colors active:opacity-70 ${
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
