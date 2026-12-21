"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { currentValue, daysInMonth, diffDays, latestLog, goalLastMonth, goalMonthTargets, monthOpening, planTouchesMonth, todayLocal, ymdOf, type PlannerGoal, type PlannerPlan } from "@habit-fire/core";
import { useI18n } from "@/lib/i18n";
import { useToast } from "@/components/Toasts";
import { newId, type PlannerData } from "@/lib/goalStore";
import { PlanSheet, type PlanDraft } from "./PlanSheet";

const WEEK = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

/** One normal calendar month, that month's target for each goal beside it, and the month's plans. */
export function MonthView({ data, goals, update }: { data: PlannerData; goals: PlannerGoal[]; update: (f: (d: PlannerData) => PlannerData) => void }) {
  const { m, fmt } = useI18n();
  const toast = useToast();
  const year = data.year;
  const today = todayLocal();
  const [month, setMonth] = useState(() => (today.startsWith(String(year)) ? Number(today.slice(5, 7)) - 1 : 0));
  const [editing, setEditing] = useState<PlanDraft | null>(null);
  const goalIds = new Set(goals.map((g) => g.id));

  const dim = daysInMonth(year, month);
  const first = ymdOf(year, month, 1);
  const lead = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7;
  const cells = [...Array<null>(lead).fill(null), ...Array.from({ length: dim }, (_, i) => ymdOf(year, month, i + 1))];
  const plans = data.plans.filter((p) => planTouchesMonth(p, year, month)).sort((a, b) => a.start.localeCompare(b.start));
  const on = (day: string) => plans.filter((p) => p.start <= day && p.end >= day);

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
  const add = (day: string) => setEditing({ id: null, title: "", goalId: goals[0]?.id ?? null, start: day, end: day });
  const monthEnd = ymdOf(year, month, dim);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <section className="card flex flex-col gap-3 p-3 sm:p-5">
        <header className="flex items-center justify-between gap-2">
          <button type="button" className="btn btn-ghost" disabled={month === 0} onClick={() => setMonth(month - 1)} aria-label={m.goal.month.previous}>
            <ChevronLeft className="h-4 w-4" aria-hidden />
          </button>
          <h2 className="font-display text-lg font-bold capitalize text-zinc-50 sm:text-xl">{fmt.monthYear(first)}</h2>
          <button type="button" className="btn btn-ghost" disabled={month === 11} onClick={() => setMonth(month + 1)} aria-label={m.goal.month.next}>
            <ChevronRight className="h-4 w-4" aria-hidden />
          </button>
        </header>
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium uppercase text-zinc-500" aria-hidden>
          {WEEK.map((w) => (
            <span key={w}>{m.weekdays.short[w]}</span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1" role="grid" aria-label={fmt.monthYear(first)}>
          {cells.map((day, i) => {
            if (!day) return <span key={`b${i}`} aria-hidden />;
            const here = on(day);
            const isToday = day === today;
            return (
              <button
                key={day}
                type="button"
                role="gridcell"
                onClick={() => add(day)}
                aria-label={m.goal.year.dayLabel(fmt.longDate(day), here.map((p) => p.title).join(", "))}
                className={`flex min-h-[3.25rem] flex-col items-stretch gap-1 rounded-lg border p-1 text-left transition-colors hover:border-zinc-600 sm:min-h-[4.5rem] sm:p-1.5 ${isToday ? "border-accent" : "border-line"}`}
              >
                <span className={`text-xs tabular-nums sm:text-sm ${isToday ? "font-bold text-accent" : "text-zinc-300"}`}>{Number(day.slice(8))}</span>
                <span className="flex flex-col gap-[3px]">
                  {here.slice(0, 3).map((p) => (
                    <span key={p.id} className={`block h-1.5 rounded-full ${p.goalId && goalIds.has(p.goalId) ? "bg-accent" : "bg-zinc-500"}`} />
                  ))}
                  {here.length > 3 && <span className="text-[10px] leading-none text-zinc-500">{m.goal.month.more(here.length - 3)}</span>}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="flex flex-col gap-4">
        <section className="card flex flex-col gap-4 p-4 sm:p-5" aria-label={m.goal.month.byGoal}>
          {goals.length === 0 && <p className="meta">{m.goal.month.noGoal}</p>}
          {goals.map((g) => {
            const target = goalMonthTargets(g)[month]!;
            const opening = monthOpening(g.start, g.target, month, goalLastMonth(g));
            const logged = latestLog(data.logs, g.id, monthEnd);
            return (
              <div key={g.id} className="flex flex-col gap-1">
                <p className="eyebrow truncate">{g.title}</p>
                <p className="stat-value text-4xl text-accent">
                  {fmt.number(target)} <span className="text-base font-semibold text-zinc-400">{g.unit}</span>
                </p>
                <p className="meta">{m.goal.month.target}</p>
                <p className="meta">
                  {m.goal.month.opening}: {fmt.number(opening)} {g.unit}
                </p>
                <p className="meta">
                  {m.goal.month.logged}: {logged ? `${fmt.number(currentValue(g, data.logs, monthEnd))} ${g.unit}` : m.goal.month.nothingLogged}
                </p>
              </div>
            );
          })}
        </section>

        <section className="card flex flex-col gap-1 p-2 sm:p-3">
          <div className="flex items-center justify-between gap-2 px-2 pt-1">
            <h3 className="eyebrow">{m.goal.month.plans}</h3>
            <button type="button" className="btn btn-ghost" onClick={() => add(today.startsWith(`${year}-${String(month + 1).padStart(2, "0")}`) ? today : first)}>
              <Plus className="h-4 w-4" aria-hidden />
              {m.goal.month.addPlan}
            </button>
          </div>
          {plans.length === 0 ? (
            <p className="meta px-2 py-3">{m.goal.month.noPlans}</p>
          ) : (
            <ul className="divide-y divide-line">
              {plans.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => setEditing({ ...p })} className="flex w-full items-center gap-3 px-2 py-3 text-left">
                    <span className={`h-3 w-3 shrink-0 rounded-[3px] ${p.goalId && goalIds.has(p.goalId) ? "bg-accent" : "bg-zinc-500"}`} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-zinc-100">{p.title || m.goal.plan.untitled}</span>
                      <span className="meta block">
                        {fmt.dayMonth(p.start)}
                        {p.end !== p.start && ` – ${fmt.dayMonth(p.end)}`} · {m.goal.plan.days(diffDays(p.start, p.end) + 1)}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <PlanSheet draft={editing} goals={goals} onSave={save} onDelete={remove} onClose={() => setEditing(null)} />
    </div>
  );
}
