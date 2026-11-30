"use client";
import {
  LocaleText,
  useLocale,
} from "@/components/i18n/LocaleProvider";
import Link from "next/link";
import { HeaderRewards, ThemeToggle } from "./HeaderUtilities";
import { usePathname, useRouter } from "next/navigation";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type TouchEvent,
} from "react";
import {
  CalendarDays,
  Compass,
  LayoutGrid,
  ListTodo,
  Radar,
  Repeat,
  User,
} from "lucide-react";
import { TRAITS } from "@habit-fire/core";
import { prefersReducedMotion } from "./motion";
import { AppearanceSync } from "./Appearance";
import { TraitIcon } from "./art/TraitIcon";
import { Crystal, AscendAvatar } from "./ascend/Crystal";
const NAV = [
  { href: "/", label: "Hôm nay", icon: CalendarDays },
  { href: "/tasks", label: "Tasks", icon: ListTodo },
  { href: "/habits", label: "Habits", icon: Repeat },
  { href: "/traits", label: "Traits", icon: Radar },
  { href: "/journey", label: "Hành trình", icon: Compass },
];
/** Pages outside the tab bar: their title, and the tab that stays highlighted. */
const SUBPAGES: Record<
  string,
  {
    title: string;
    tab: string;
  }
> = {
  "/shop": { title: "Phần thưởng", tab: "/traits" },
  "/profile": { title: "Hồ sơ", tab: "/traits" },
  "/settings": { title: "Settings", tab: "/traits" },
  "/streaks": { title: "Giữ combo", tab: "/traits" },
};
const isActive = (href: string, pathname: string) => {
  const owner = SUBPAGES[pathname]?.tab;
  if (owner) return href === owner;
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
};
const tabIndex = (pathname: string) =>
  NAV.findIndex((n) => isActive(n.href, pathname));
type Box = {
  left: number;
  top: number;
  width: number;
  height: number;
};
/*
 * Every page renders its own <AppShell>, so the shell remounts on each tab switch.
 * Module-level memory survives client-side navigation and lets the new shell know
 * where the user came from: which way to slide the page, and where the nav
 * indicator was so it can glide to its new spot instead of jumping.
 */
const memory: {
  tab: number;
  boxes: Record<string, Box | undefined>;
  mounted: boolean;
} = {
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
      const el = container.current?.querySelector<HTMLElement>(
        "[data-active='true']",
      );
      const next =
        el && el.offsetWidth > 0
          ? {
              left: el.offsetLeft,
              top: el.offsetTop,
              width: el.offsetWidth,
              height: el.offsetHeight,
            }
          : undefined;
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
  const start = useRef<{
    x: number;
    y: number;
    t: number;
  } | null>(null);
  const scrollsSideways = (el: Element | null): boolean => {
    for (
      let node = el;
      node && node !== document.body;
      node = node.parentElement
    ) {
      if (node.matches("input, textarea, select, [data-no-swipe]")) return true;
      const style = getComputedStyle(node);
      if (
        /(auto|scroll)/.test(style.overflowX) &&
        node.scrollWidth > node.clientWidth + 1
      )
        return true;
    }
    return false;
  };
  return {
    onTouchStart(e: TouchEvent) {
      const t = e.touches[0];
      start.current =
        e.touches.length === 1 && !scrollsSideways(e.target as Element)
          ? { x: t.clientX, y: t.clientY, t: Date.now() }
          : null;
    },
    onTouchEnd(e: TouchEvent) {
      const s = start.current;
      start.current = null;
      if (!s) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - s.x;
      const dy = t.clientY - s.y;
      if (
        Date.now() - s.t > 600 ||
        Math.abs(dx) < 70 ||
        Math.abs(dx) < Math.abs(dy) * 2
      )
        return;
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
  const { t: tx, localeTag } = useLocale();
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={typeof label === "string" ? tx(label) : undefined}
      className={`shell-action ${tone === "primary" ? "shell-action-primary" : ""} ${className}`}
    >
      {<LocaleText text={children} />}
    </button>
  );
}
/** Read-only header value (e.g. coin balance) with the same footprint as a ShellAction. */
export function ShellStat({
  children,
  label,
}: {
  children: ReactNode;
  label?: string;
}) {
  const { t: tx, localeTag } = useLocale();
  return (
    <span
      className="shell-action shell-stat"
      title={typeof label === "string" ? tx(label) : undefined}
      aria-label={typeof label === "string" ? tx(label) : undefined}
    >
      {<LocaleText text={children} />}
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
      if (
        t?.closest(
          "input, textarea, select, [contenteditable='true'], [role='dialog']",
        )
      )
        return;
      const n = Number(e.key);
      if (n >= 1 && n <= NAV.length) router.push(NAV[n - 1].href);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);
}
/** App mark: three rising bars, one per stage of growth, in the user's accent colour. */
export function BrandMark({ className = "" }: { className?: string }) {
  const { t: tx, localeTag } = useLocale();
  return <Crystal className={className} size={24} />;
}
/** Foot of the sidebar: the eight traits as a quiet legend that links to the Traits tab. */
function SidebarTraits() {
  const { t: tx, localeTag } = useLocale();
  return (
    <Link
      href="/traits"
      className="sidebar-traits"
      aria-label={tx("Your traits")}
    >
      {TRAITS.map((t) => (
        <span key={t.key} title={tx(t.name)}>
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
export function AppShell({
  children,
  actions,
}: {
  children: ReactNode;
  actions?: ReactNode;
}) {
  const { t: tx, localeTag } = useLocale();
  const pathname = usePathname();
  const dir = useDirection(pathname);
  const side = useIndicator("side", pathname);
  const mobile = useIndicator("mobile", pathname);
  const swipe = useSwipeNav(pathname);
  useTabHotkeys();
  const title =
    SUBPAGES[pathname]?.title ?? NAV[tabIndex(pathname)]?.label ?? "ASCEND";
  // The chrome only fades in on the very first load, not on every tab switch.
  const [firstMount] = useState(() => !memory.mounted);
  useEffect(() => {
    memory.mounted = true;
  }, []);
  const glide = (on: boolean) => (on ? "nav-glide" : "");
  return (
    <div className="app-frame">
      <AppearanceSync />
      <aside
        className={`${firstMount ? "animate-side-in" : ""} sidebar`}
        aria-label={tx("Sidebar")}
      >
        <Link
          href="/"
          className="sidebar-brand"
          aria-label={tx("ASCEND, Today")}
        >
          <span className="brand-mark flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
            <BrandMark className="h-6 w-6" />
          </span>
          <span className="sidebar-label font-display text-lg font-semibold leading-none text-zinc-50">
            <LocaleText text={"ASCEND"} />
          </span>
        </Link>

        <nav
          ref={side.container}
          aria-label={tx("Main")}
          className="sidebar-nav"
        >
          {side.box && (
            <span
              className={`side-indicator ${glide(side.animate)}`}
              style={{ top: side.box.top, height: side.box.height }}
              aria-hidden
            />
          )}
          {NAV.map(({ href, label, icon: Icon }, i) => {
            const active = isActive(href, pathname);
            return (
              <Link
                key={href}
                href={href}
                data-active={active}
                aria-current={active ? "page" : undefined}
                aria-keyshortcuts={String(i + 1)}
                title={`${tx(label)} (${i + 1})`}
                className={`side-link ${active ? "side-link-active" : ""}`}
              >
                <Icon className="side-icon" strokeWidth={active ? 2.4 : 2} />
                <span className="sidebar-label-rail">
                  {<LocaleText text={label} />}
                </span>
                <kbd className="side-kbd">{i + 1}</kbd>
              </Link>
            );
          })}
        </nav>

        <p className="ascend-sidebar-motto">
          <LocaleText text={"Level up your everyday"} />
        </p>
        <SidebarTraits />
        <Link href="/profile" className="ascend-profile-link">
          <AscendAvatar size={32} />
          <span>
            <LocaleText text={"H\u1ED3 s\u01A1 & c\u00E0i \u0111\u1EB7t"} />
          </span>
        </Link>
      </aside>

      <div className="shell-x flex min-h-dvh w-full min-w-0 flex-col pb-nav">
        <div
          className={`${firstMount ? "animate-fade" : ""} shell-bar bar-rule sticky top-0 z-30 mb-4 bg-base/85 backdrop-blur-md sm:mb-6`}
        >
          <header className="flex h-[var(--bar-h)] items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="brand-mark flex h-10 w-10 shrink-0 items-center justify-center rounded-xl sm:hidden">
                <BrandMark className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase leading-none tracking-wider text-zinc-500">
                  <LocaleText text={"ASCEND"} />
                </p>
                <h1
                  key={title}
                  className="animate-title font-display mt-1 truncate text-xl font-bold leading-none text-zinc-50 sm:text-2xl"
                  style={{ ["--dir" as string]: dir }}
                >
                  {<LocaleText text={title} />}
                </h1>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {actions}
              <HeaderRewards />
              <ThemeToggle />
              {!SUBPAGES[pathname] && (
              <Link
                href="/profile"
                aria-label={tx("Hồ sơ cá nhân")}
                className="ascend-header-avatar"
              >
                <AscendAvatar size={34} />
              </Link>
              )}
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
          {<LocaleText text={children} />}
        </main>
      </div>

      <nav
        ref={mobile.container}
        aria-label={tx("Main")}
        className="bottom-nav fixed inset-x-0 bottom-0 z-40 grid border-t border-line bg-base/90 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur-md sm:hidden"
      >
        {mobile.box && (
          <span
            className={`mobile-indicator ${glide(mobile.animate)}`}
            style={{
              left: mobile.box.left + mobile.box.width / 2 - 26,
              top: mobile.box.top + 6,
              width: 52,
            }}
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
              className={`relative flex h-[var(--nav-item-h)] flex-col items-center justify-start gap-1 pt-2.5 text-[11px] font-medium transition-colors active:scale-95 ${active ? "text-accent" : "text-zinc-500"}`}
            >
              <Icon
                className={`h-5 w-5 transition-transform duration-300 ${active ? "scale-110" : ""}`}
                strokeWidth={active ? 2.4 : 2}
              />
              {<LocaleText text={label} />}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
