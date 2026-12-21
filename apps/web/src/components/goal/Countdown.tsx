"use client";

import { Flag } from "lucide-react";
import { currentValue, daysToTarget, goalEndDate, progressOf, remaining, todayLocal, type PlannerGoal, type PlannerLog } from "@habit-fire/core";
import { useI18n } from "@/lib/i18n";

/**
 * Big countdown numbers for each major goal: what is left to the target (it falls as results are
 * logged) and the days left in the year.
 */
export function Countdown({ goals, logs }: { goals: PlannerGoal[]; logs: PlannerLog[] }) {
  const { m, fmt } = useI18n();
  const today = todayLocal();
  if (goals.length === 0) return null;
  const solo = goals.length === 1;
  return (
    <section aria-label={m.goal.countdown.title} className={`grid gap-3 ${solo ? "" : "grid-cols-2 lg:grid-cols-4"}`}>
      {goals.map((g) => {
        const now = currentValue(g, logs);
        const left = remaining(g, now);
        const done = left === 0;
        const pct = Math.round(progressOf(g, now) * 100);
        const days = daysToTarget(g, today);
        return (
          <article key={g.id} className={`card flex min-w-0 flex-col gap-2 p-4 ${solo ? "sm:p-5" : ""}`}>
            <p className="eyebrow min-w-0">
              <Flag className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span className="truncate">{g.title}</span>
            </p>
            <div className={`flex ${solo ? "flex-wrap items-end gap-x-8 gap-y-3" : "flex-col gap-2"}`}>
              <div className="min-w-0">
                {done ? (
                  <p className="stat-value text-3xl text-accent sm:text-4xl">{m.goal.countdown.reached}</p>
                ) : (
                  <p className={`stat-value leading-none text-accent ${solo ? "text-6xl sm:text-7xl" : "text-4xl sm:text-5xl"}`}>
                    {fmt.number(left)}
                  </p>
                )}
                <p className="meta mt-1.5 truncate">{done ? m.goal.countdown.reachedNote : m.goal.countdown.toGo(g.unit)}</p>
              </div>
              <div className="min-w-0">
                <p className={`stat-value leading-none ${solo ? "text-5xl sm:text-6xl" : "text-3xl sm:text-4xl"}`}>
                  {fmt.number(days)}
                </p>
                <p className="meta mt-1.5">{m.goal.countdown.daysLeft}</p>
              </div>
            </div>
            <div className="meter" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={m.goal.countdown.ofTarget(pct)}>
              <span className="meter-fill" style={{ width: `${pct}%` }} />
            </div>
            <p className="meta">
              {m.goal.countdown.ofTarget(pct)} · {fmt.number(g.start)} → {fmt.number(g.target)} {g.unit} · {m.goal.by(fmt.dayMonth(goalEndDate(g)))}
            </p>
          </article>
        );
      })}
    </section>
  );
}
