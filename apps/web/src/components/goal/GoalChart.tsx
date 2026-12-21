"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { daysInYear, diffDays, goalEndDate, goalLastMonth, goalMonthTargets, tidy, ymdOf, type PlannerGoal, type PlannerLog } from "@habit-fire/core";
import { useI18n } from "@/lib/i18n";

const H = 260;
const PAD = { l: 44, r: 14, t: 14, b: 26 };

/** The planned line (start to target, one even step per month) against the results actually logged. */
export function GoalChart({ goal, logs }: { goal: PlannerGoal; logs: PlannerLog[] }) {
  const { m, fmt } = useI18n();
  // Drawn in real pixels, so the text stays readable on a phone instead of shrinking with the picture.
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(320);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => setW(Math.max(260, Math.round(el.clientWidth)));
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const total = daysInYear(goal.year);
  const first = ymdOf(goal.year, 0, 1);
  const mine = logs.filter((l) => l.goalId === goal.id && l.date.startsWith(String(goal.year))).sort((a, b) => a.date.localeCompare(b.date));
  const targets = goalMonthTargets(goal);
  const last = goalLastMonth(goal);
  const endOfGoal = diffDays(first, goalEndDate(goal)) + 1;

  const values = [goal.start, goal.target, ...mine.map((l) => l.value)];
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  if (hi === lo) hi = lo + 1;
  const room = (hi - lo) * 0.08;
  lo -= room;
  hi += room;

  const x = (day: number) => PAD.l + (day / total) * (W - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + (1 - (v - lo) / (hi - lo)) * (H - PAD.t - PAD.b);

  // Month m ends on the day before month m+1 starts; December ends on the last day.
  const endDay = (mo: number) => (mo === 11 ? total : diffDays(first, ymdOf(goal.year, mo + 1, 1)));
  // The line runs to the target date; after it there is nothing left to plan.
  const planned = [[0, goal.start] as const, ...targets.slice(0, last + 1).map((t, mo) => [mo === last ? endOfGoal : endDay(mo), t] as const)];
  const plannedPath = planned.map(([d, v], i) => `${i === 0 ? "M" : "L"}${x(d).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  const loggedPoints = mine.map((l) => ({ ...l, px: x(diffDays(first, l.date) + 0.5), py: y(l.value) }));
  const loggedPath = loggedPoints.map((p, i) => `${i === 0 ? "M" : "L"}${p.px.toFixed(1)} ${p.py.toFixed(1)}`).join(" ");
  const ticks = [lo + room, (lo + hi) / 2, hi - room].map(tidy);

  return (
    <figure className="flex flex-col gap-2">
      <div ref={box} className="w-full">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={m.goal.goal.chartAria(goal.title)} className="block">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1} />
            <text x={PAD.l - 6} y={y(t) + 4} textAnchor="end" fontSize={11} fill="currentColor" className="text-zinc-500">
              {fmt.number(t)}
            </text>
          </g>
        ))}
        {Array.from({ length: 12 }, (_, mo) => (
          <text key={mo} x={x(diffDays(first, ymdOf(goal.year, mo, 1)) + (endDay(mo) - diffDays(first, ymdOf(goal.year, mo, 1))) / 2)} y={H - 7} textAnchor="middle" fontSize={10} fill="currentColor" className="text-zinc-500">
            {fmt.monthTiny(ymdOf(goal.year, mo, 1))}
          </text>
        ))}
        <path d={plannedPath} fill="none" stroke="currentColor" className="text-zinc-400" strokeWidth={2} strokeDasharray="6 5" />
        {planned.slice(1).map(([d, v], i) => (
          <circle key={i} cx={x(d)} cy={y(v)} r={2.5} fill="currentColor" className="text-zinc-400" />
        ))}
        {loggedPoints.length > 1 && <path d={loggedPath} fill="none" stroke="var(--accent)" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />}
        {loggedPoints.map((p) => (
          <circle key={p.id} cx={p.px} cy={p.py} r={4.5} fill="var(--accent)" stroke="var(--surface)" strokeWidth={2}>
            <title>{`${fmt.longDate(p.date)}: ${fmt.number(p.value)} ${goal.unit}`}</title>
          </circle>
        ))}
      </svg>
      </div>
      <figcaption className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-zinc-400">
        <span className="flex items-center gap-1.5">
          <svg width="22" height="6" aria-hidden>
            <line x1="0" x2="22" y1="3" y2="3" stroke="currentColor" strokeWidth="2" strokeDasharray="5 4" />
          </svg>
          {m.goal.goal.chartPlanned}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-accent" aria-hidden />
          {m.goal.goal.chartLogged}
        </span>
      </figcaption>
    </figure>
  );
}
