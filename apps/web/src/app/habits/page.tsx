"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { LayoutGrid, List, Plus, Rows3 } from "lucide-react";
import { AppShell, ShellAction } from "@/components/AppShell";
import { SubNav } from "@/components/SubNav";
import { EmptyState } from "@/components/ui/EmptyState";
import { Segmented } from "@/components/ui/Segmented";
import { ItemIcon } from "@/components/ui/IconPicker";
import { EMPTY, HabitForm } from "@/components/habits/HabitForm";
import { CheckButton, MonthGrid, StreakBadge, WeekStrip } from "@/components/habits/HabitViews";
import { useHabits } from "@/components/habits/useHabits";
import type { Habit } from "@/lib/api";
import { useT } from "@/lib/i18n";

type Layout = "cards" | "grid" | "list";
type Period = "week" | "month";
const LAYOUTS: { key: Layout; icon: typeof Rows3 }[] = [
  { key: "cards", icon: Rows3 },
  { key: "grid", icon: LayoutGrid },
  { key: "list", icon: List },
];
const STORE = "hf_habits_view";

/** Remembered per browser: a viewing convenience, not account data. */
function readView(): { layout: Layout; period: Period } {
  try {
    const v = JSON.parse(localStorage.getItem(STORE) ?? "{}");
    return {
      layout: ["cards", "grid", "list"].includes(v.layout) ? v.layout : "cards",
      period: v.period === "month" ? "month" : "week",
    };
  } catch {
    return { layout: "cards", period: "week" };
  }
}

/**
 * Habits: each item shows only its icon, name, check button and streak, with this week or this
 * month under it. Tap an item for its detail page (edit, archive, delete, notes, timer).
 * A floating button switches the layout: cards (full width), grid (two columns) or list (titles).
 */
export default function HabitsPage() {
  const { habits, today, doneOf, doneToday, streakOf, toggle, busy, load } = useHabits();
  const [creating, setCreating] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [layout, setLayout] = useState<Layout>("cards");
  const [period, setPeriod] = useState<Period>("week");
  const m = useT();

  useEffect(() => {
    const v = readView();
    setLayout(v.layout);
    setPeriod(v.period);
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify({ layout, period }));
    } catch {
      /* private mode: the view just isn't remembered */
    }
  }, [layout, period]);

  const visible = (habits ?? []).filter((h) => h.isArchived === showArchived);

  return (
    <AppShell
      actions={
        <ShellAction tone="primary" onClick={() => setCreating(true)}>
          <Plus /> {m.habits.newHabit}
        </ShellAction>
      }
    >
      {creating && (
        <HabitForm
          habitId={null}
          initial={EMPTY}
          onCancel={() => setCreating(false)}
          onSaved={() => {
            setCreating(false);
            void load();
          }}
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <SubNav
          label={m.habits.status}
          items={[
            { key: "active", label: m.habits.active, count: (habits ?? []).filter((h) => !h.isArchived).length },
            { key: "archived", label: m.habits.archived, count: (habits ?? []).filter((h) => h.isArchived).length },
          ]}
          value={showArchived ? "archived" : "active"}
          onChange={(k) => setShowArchived(k === "archived")}
        />
        {layout !== "list" && (
          <Segmented
            ariaLabel={m.habits.period}
            size="sm"
            className="w-40"
            value={period}
            options={[
              { value: "week", label: m.habits.week },
              { value: "month", label: m.habits.month },
            ]}
            onChange={setPeriod}
          />
        )}
      </div>

      {habits === null ? (
        <div className="skeleton h-40" />
      ) : visible.length === 0 ? (
        <EmptyState glyph={showArchived ? "scroll" : "repeat"} title={showArchived ? m.habits.noArchived : m.habits.startFirst}>
          {showArchived ? m.habits.noArchivedBody : m.habits.startFirstBody}
        </EmptyState>
      ) : (
        <ul
          className={`stagger grid gap-2 ${layout === "grid" ? "grid-cols-2 lg:grid-cols-3" : layout === "cards" ? "lg:grid-cols-2" : "gap-1.5"}`}
        >
          {visible.map((h) => (
            <HabitItem
              key={h.id}
              habit={h}
              layout={layout}
              period={period}
              today={today}
              done={doneOf(h.id)}
              checked={doneToday(h.id)}
              streak={streakOf(h)}
              busy={busy === h.id}
              onCheck={() => toggle(h)}
            />
          ))}
        </ul>
      )}

      {/* Room under the last item so the floating button never covers it. */}
      <div className="h-14" aria-hidden />
      <LayoutFab value={layout} onChange={setLayout} />
    </AppShell>
  );
}

function HabitItem({
  habit: h,
  layout,
  period,
  today,
  done,
  checked,
  streak,
  busy,
  onCheck,
}: {
  habit: Habit;
  layout: Layout;
  period: Period;
  today: string;
  done: Set<string>;
  checked: boolean;
  streak: number;
  busy: boolean;
  onCheck: () => void;
}) {
  const m = useT();
  const checkLabel = checked ? m.habits.uncheck(h.title) : m.habits.check(h.title);
  const archived = h.isArchived;
  if (layout === "list") {
    return (
      <li>
        <Link href={`/habits/${h.id}`} className="card lift flex min-h-12 items-center gap-2.5 px-3 py-1.5">
          <ItemIcon icon={h.icon} className={`text-lg ${archived ? "opacity-40 grayscale" : ""}`} />
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{h.title}</span>
          {!archived && <CheckButton done={checked} busy={busy} onClick={onCheck} label={checkLabel} />}
        </Link>
      </li>
    );
  }
  const grid = layout === "grid";
  return (
    <li>
      <Link href={`/habits/${h.id}`} className={`card lift flex h-full flex-col gap-2.5 ${grid ? "p-2.5" : "p-3"}`}>
        <div className="flex min-w-0 items-center gap-2">
          <ItemIcon icon={h.icon} className={`${grid ? "text-lg" : "text-xl"} ${archived ? "opacity-40 grayscale" : ""}`} />
          <span className={`min-w-0 flex-1 font-medium leading-snug ${grid ? "line-clamp-2 text-[13px]" : "truncate text-sm"}`}>{h.title}</span>
          {!grid && <StreakBadge n={streak} />}
          {!archived && <CheckButton done={checked} busy={busy} onClick={onCheck} label={checkLabel} />}
        </div>
        {grid && <StreakBadge n={streak} />}
        {today &&
          (period === "week" ? (
            <WeekStrip rule={h.frequencyRule} done={done} today={today} />
          ) : (
            <MonthGrid rule={h.frequencyRule} done={done} today={today} compact={grid} />
          ))}
      </Link>
    </li>
  );
}

/** Floating layout switcher above the bottom bar: tap to open, pick cards, grid or list. */
function LayoutFab({ value, onChange }: { value: Layout; onChange: (l: Layout) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const m = useT();
  const Current = LAYOUTS.find((l) => l.key === value)!.icon;

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [open]);

  return (
    <div ref={box} className="layout-fab" data-no-swipe>
      {open && (
        <div className="animate-fade mb-2 flex flex-col gap-1 rounded-2xl border border-line bg-surface/95 p-1.5 shadow-xl backdrop-blur-md" role="menu" aria-label={m.habits.layout}>
          {LAYOUTS.map(({ key, icon: Icon }) => (
            <button
              key={key}
              type="button"
              role="menuitemradio"
              aria-checked={value === key}
              onClick={() => {
                onChange(key);
                setOpen(false);
              }}
              className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm ${value === key ? "bg-accent/15 text-accent" : "text-zinc-300 hover:bg-white/5"}`}
            >
              <Icon className="h-4 w-4" />
              {m.habits.layouts[key]}
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={m.habits.layout}
        title={m.habits.layout}
        onClick={() => setOpen((o) => !o)}
        className="ml-auto flex h-12 w-12 items-center justify-center rounded-full bg-accent text-base shadow-lg shadow-black/40 transition-transform active:scale-90"
      >
        <Current className="h-5 w-5" />
      </button>
    </div>
  );
}
