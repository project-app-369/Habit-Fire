"use client";

import { useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { addDays, daysInMonth, diffDays, orderedRange, todayLocal, ymdOf, type PlannerGoal, type PlannerPlan } from "@habit-fire/core";
import { useI18n } from "@/lib/i18n";
import { useToast } from "@/components/Toasts";
import { newId, type PlannerData } from "@/lib/goalStore";
import { PlanSheet, type PlanDraft } from "./PlanSheet";

type Gesture =
  | { mode: "create"; anchor: string; moved: boolean }
  | { mode: "move"; id: string; grab: number; origin: PlannerPlan; moved: boolean }
  | { mode: "start" | "end"; id: string; origin: PlannerPlan; moved: boolean };

const dayAt = (x: number, y: number): string | null => (document.elementFromPoint(x, y) as HTMLElement | null)?.closest<HTMLElement>("[data-day]")?.dataset.day ?? null;

/**
 * All the days of the year, one row per month, one box per day. Drag across empty days to add a
 * plan, drag a plan to move it, drag its first or last box to change its length. Goal work shows in
 * the accent colour, everything else in grey.
 */
export function YearView({ data, goals, update }: { data: PlannerData; goals: PlannerGoal[]; update: (f: (d: PlannerData) => PlannerData) => void }) {
  const { m, fmt } = useI18n();
  const toast = useToast();
  const year = data.year;
  const today = todayLocal();
  const grid = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  /** The block being dragged, shown instead of the saved one while the finger is down. */
  const [live, setLive] = useState<{ id: string | null; start: string; end: string } | null>(null);
  const [editing, setEditing] = useState<PlanDraft | null>(null);

  const goalIds = useMemo(() => new Set(goals.map((g) => g.id)), [goals]);
  const first = ymdOf(year, 0, 1);
  const last = ymdOf(year, 11, 31);
  const plans = data.plans.filter((p) => p.end >= first && p.start <= last);
  const shown = plans.map((p) => (live && live.id === p.id ? { ...p, start: live.start, end: live.end } : p));
  if (live && live.id === null) shown.push({ id: "__new", title: "", goalId: goals[0]?.id ?? null, start: live.start, end: live.end });

  // The plan on top of each day: later plans cover earlier ones.
  const topOn = useMemo(() => {
    const map = new Map<string, PlannerPlan>();
    for (const p of shown) {
      for (let d = p.start < first ? first : p.start; d <= (p.end > last ? last : p.end); d = addDays(d, 1)) map.set(d, p);
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown.map((p) => `${p.id}${p.start}${p.end}`).join("|"), first, last]);

  const inYear = (d: string) => (d < first ? first : d > last ? last : d);

  function down(e: RPointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    const day = dayAt(e.clientX, e.clientY);
    if (!day) return;
    e.preventDefault();
    grid.current?.setPointerCapture(e.pointerId);
    const hit = [...plans].reverse().find((p) => p.start <= day && p.end >= day);
    if (!hit) {
      gesture.current = { mode: "create", anchor: day, moved: false };
      setLive({ id: null, start: day, end: day });
    } else if (hit.start !== hit.end && day === hit.start) {
      gesture.current = { mode: "start", id: hit.id, origin: hit, moved: false };
      setLive({ id: hit.id, start: hit.start, end: hit.end });
    } else if (hit.start !== hit.end && day === hit.end) {
      gesture.current = { mode: "end", id: hit.id, origin: hit, moved: false };
      setLive({ id: hit.id, start: hit.start, end: hit.end });
    } else {
      gesture.current = { mode: "move", id: hit.id, grab: diffDays(hit.start, day), origin: hit, moved: false };
      setLive({ id: hit.id, start: hit.start, end: hit.end });
    }
  }

  function move(e: RPointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g) return;
    const day = dayAt(e.clientX, e.clientY);
    if (!day) return;
    if (g.mode === "create") {
      const r = orderedRange(g.anchor, day);
      g.moved = g.moved || day !== g.anchor;
      setLive({ id: null, ...r });
    } else if (g.mode === "move") {
      const len = diffDays(g.origin.start, g.origin.end);
      let start = addDays(day, -g.grab);
      if (start < first) start = first;
      if (addDays(start, len) > last) start = addDays(last, -len);
      g.moved = g.moved || start !== g.origin.start;
      setLive({ id: g.id, start, end: addDays(start, len) });
    } else if (g.mode === "start") {
      const start = inYear(day) > g.origin.end ? g.origin.end : inYear(day);
      g.moved = g.moved || start !== g.origin.start;
      setLive({ id: g.id, start, end: g.origin.end });
    } else {
      const end = inYear(day) < g.origin.start ? g.origin.start : inYear(day);
      g.moved = g.moved || end !== g.origin.end;
      setLive({ id: g.id, start: g.origin.start, end });
    }
  }

  function up() {
    const g = gesture.current;
    gesture.current = null;
    const l = live;
    setLive(null);
    if (!g || !l) return;
    if (g.mode === "create") {
      setEditing({ id: null, title: "", goalId: goals[0]?.id ?? null, start: l.start, end: l.end });
    } else if (!g.moved) {
      setEditing({ ...g.origin });
    } else {
      update((d) => ({ ...d, plans: d.plans.map((p) => (p.id === g.id ? { ...p, start: l.start, end: l.end } : p)) }));
    }
  }

  function cancel() {
    gesture.current = null;
    setLive(null);
  }

  function save(p: PlanDraft) {
    const id = p.id ?? newId();
    update((d) => {
      const next: PlannerPlan = { id, title: p.title, goalId: p.goalId && goalIds.has(p.goalId) ? p.goalId : null, start: p.start, end: p.end };
      return { ...d, plans: p.id ? d.plans.map((x) => (x.id === id ? next : x)) : [...d.plans, next] };
    });
    setEditing(null);
  }

  function remove(id: string) {
    update((d) => ({ ...d, plans: d.plans.filter((p) => p.id !== id) }));
    setEditing(null);
    toast("info", m.goal.plan.deleted);
  }

  const sorted = [...plans].sort((a, b) => a.start.localeCompare(b.start));
  const planDays = new Set(topOn.keys()).size;

  return (
    <div className="flex flex-col gap-4">
      <section className="card flex flex-col gap-3 p-3 sm:p-5">
        <p className="meta">{m.goal.year.help}</p>
        <div
          ref={grid}
          className="flex touch-none select-none flex-col gap-[3px]"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={cancel}
          role="grid"
          aria-label={m.goal.yearLabel(year)}
        >
          {Array.from({ length: 12 }, (_, month) => {
            const dim = daysInMonth(year, month);
            return (
              <div key={month} role="row" className="flex items-center gap-1.5 sm:gap-2.5">
                <span className="w-7 shrink-0 text-[10px] font-semibold uppercase leading-none text-zinc-500 sm:w-10 sm:text-xs">{fmt.monthTiny(ymdOf(year, month, 1))}</span>
                <div className="grid min-w-0 flex-1 gap-[2px] sm:gap-[3px]" style={{ gridTemplateColumns: "repeat(31, minmax(0, 1fr))" }}>
                  {Array.from({ length: 31 }, (_, i) => {
                    if (i >= dim) return <span key={i} aria-hidden />;
                    const day = ymdOf(year, month, i + 1);
                    const p = topOn.get(day);
                    const goalWork = !!p && p.goalId !== null && goalIds.has(p.goalId);
                    const isStart = !!p && p.start === day && p.start !== p.end;
                    const isEnd = !!p && p.end === day && p.start !== p.end;
                    const tone = !p ? "bg-line" : goalWork ? "bg-accent" : "bg-zinc-500";
                    const edge = isStart || isEnd ? "cursor-ew-resize" : p ? "cursor-grab" : "cursor-cell";
                    return (
                      <span
                        key={i}
                        role="gridcell"
                        data-day={day}
                        aria-label={m.goal.year.dayLabel(fmt.longDate(day), p?.title ?? "")}
                        title={p?.title || undefined}
                        className={`aspect-square rounded-[3px] ${tone} ${edge} ${day === today ? "outline outline-2 outline-offset-1 outline-zinc-100" : ""} ${p ? "opacity-100" : "opacity-70"}`}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
        <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-400" aria-label="Legend">
          <li className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-[3px] bg-accent" aria-hidden />
            {m.goal.year.legendGoal}
          </li>
          <li className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-[3px] bg-zinc-500" aria-hidden />
            {m.goal.year.legendOther}
          </li>
          <li className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-[3px] bg-line outline outline-2 outline-offset-1 outline-zinc-100" aria-hidden />
            {m.goal.year.legendToday}
          </li>
          <li className="ml-auto tabular-nums">{m.goal.year.plansTotal(plans.length, planDays)}</li>
        </ul>
        {goals.length === 0 && <p className="meta">{m.goal.year.noGoalsHint}</p>}
      </section>

      {sorted.length > 0 && (
        <ul className="card divide-y divide-line">
          {sorted.map((p) => {
            const goalWork = p.goalId !== null && goalIds.has(p.goalId);
            return (
              <li key={p.id}>
                <button type="button" onClick={() => setEditing({ ...p })} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                  <span className={`h-3 w-3 shrink-0 rounded-[3px] ${goalWork ? "bg-accent" : "bg-zinc-500"}`} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-zinc-100">{p.title || m.goal.plan.untitled}</span>
                    <span className="meta block">
                      {fmt.dayMonth(p.start)}
                      {p.end !== p.start && ` – ${fmt.dayMonth(p.end)}`} · {m.goal.plan.days(diffDays(p.start, p.end) + 1)}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <PlanSheet draft={editing} goals={goals} onSave={save} onDelete={remove} onClose={() => setEditing(null)} />
    </div>
  );
}
