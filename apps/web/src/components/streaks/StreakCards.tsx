"use client";

import { CalendarDays, CalendarRange, Flame as FlameIcon } from "lucide-react";
import { GameArt } from "@/components/GameArt";
import type { ActivityData } from "@/lib/api";
import { CountUp, ProgressRing } from "@/components/motion";

export type StreakLens = "runs" | "weeks" | "months";

type Period = ActivityData["streaks"]["weekly"]["periods"][number];

/** Flame model that grows with the current daily streak. */
function streakFlame(days: number) {
  return days >= 30 ? "flame_inferno" : days >= 7 ? "flame_blaze" : days >= 3 ? "flame_ember" : days >= 1 ? "flame_spark" : "flame_cold_ash";
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function periodLabel(p: Period, unit: "week" | "month") {
  const [, m, d] = p.start.split("-").map(Number);
  return unit === "week" ? `Week of ${MONTHS[m! - 1]} ${d}` : `${MONTHS[m! - 1]} ${p.start.slice(0, 4)}`;
}

/** Daily / weekly / monthly streak cards. Clicking one highlights its streak on the focus map. */
export function StreakCards({
  data,
  active,
  onSelect,
}: {
  data: ActivityData;
  active: StreakLens | null;
  onSelect: (lens: StreakLens) => void;
}) {
  const { daily, weekly, monthly } = data.streaks;
  const today = data.days.at(-1);
  const todayRatio = today && today.dueCount > 0 ? today.completedCount / today.dueCount : today?.completedCount ? 1 : 0;

  return (
    <section className="stagger grid gap-3 sm:grid-cols-3">
      <Card
        active={active === "runs"}
        onClick={() => onSelect("runs")}
        icon={<FlameIcon className="h-4 w-4 text-ember" />}
        title="Daily streak"
        art={streakFlame(daily.current)}
        value={daily.current}
        unit={daily.current === 1 ? "day" : "days"}
        best={daily.longest}
        ring={{ value: todayRatio, label: `${Math.round(todayRatio * 100)}%`, color: "#ff6b2c" }}
        hint={
          <span className="flex items-center gap-1">
            <GameArt name="item_streak_shield" size={16} /> {daily.shields} shield{daily.shields === 1 ? "" : "s"} left · ring = today
          </span>
        }
      />
      <Card
        active={active === "weeks"}
        onClick={() => onSelect("weeks")}
        icon={<CalendarRange className="h-4 w-4 text-gold" />}
        title="Weekly streak"
        art="item_xp_crystal"
        value={weekly.current}
        unit={weekly.current === 1 ? "week" : "weeks"}
        best={weekly.longest}
        ring={{
          value: weekly.currentPeriod.activeDays / weekly.target,
          label: `${weekly.currentPeriod.activeDays}/${weekly.target}`,
          color: "#ffb84d",
        }}
        hint={<span>Goal: {weekly.target} active days a week</span>}
        periods={weekly.periods.slice(-12)}
        unitKey="week"
      />
      <Card
        active={active === "months"}
        onClick={() => onSelect("months")}
        icon={<CalendarDays className="h-4 w-4 text-inferno" />}
        title="Monthly streak"
        art="item_trophy"
        value={monthly.current}
        unit={monthly.current === 1 ? "month" : "months"}
        best={monthly.longest}
        ring={{
          value: monthly.currentPeriod.activeDays / monthly.target,
          label: `${monthly.currentPeriod.activeDays}/${monthly.target}`,
          color: "#38bdf8",
        }}
        hint={<span>Goal: {monthly.target} active days a month</span>}
        periods={monthly.periods.slice(-12)}
        unitKey="month"
      />
    </section>
  );
}

function Card({
  active,
  onClick,
  icon,
  art,
  title,
  value,
  unit,
  best,
  ring,
  hint,
  periods,
  unitKey,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  art: string;
  title: string;
  value: number;
  unit: string;
  best: number;
  ring: { value: number; label: string; color: string };
  hint: React.ReactNode;
  periods?: Period[];
  unitKey?: "week" | "month";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`card lift flex flex-col gap-3 p-4 text-left ${active ? "!border-ember/70 shadow-[0_0_0_1px_rgb(255_107_44/0.35)]" : ""}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
            {icon} {title}
          </p>
          <p className="mt-1 flex items-center gap-1.5">
            <GameArt name={art} size={44} className="-my-1 -ml-1" />
            <CountUp value={value} className="font-display text-4xl font-bold text-zinc-50" />
            <span className="text-sm text-zinc-400">{unit}</span>
          </p>
          <p className="text-[11px] text-zinc-500">Best {best}</p>
        </div>
        <ProgressRing value={ring.value} color={ring.color}>
          {ring.label}
        </ProgressRing>
      </div>
      {periods && unitKey && (
        <div className="flex items-end gap-1" aria-label={`Last ${periods.length} ${unitKey}s`}>
          {periods.map((p, i) => (
            <span
              key={p.start}
              title={`${periodLabel(p, unitKey)}: ${p.activeDays}/${p.target} active days${p.inProgress ? " (in progress)" : ""}`}
              className="animate-rise flex-1 rounded-sm"
              style={{
                animationDelay: `${200 + i * 35}ms`,
                height: `${8 + Math.min(1, p.activeDays / p.target) * 16}px`,
                background: p.met ? ring.color : p.inProgress ? "transparent" : "#262936",
                border: p.inProgress ? `1px dashed ${ring.color}` : undefined,
                opacity: p.met ? 1 : 0.9,
              }}
            />
          ))}
        </div>
      )}
      <p className="text-[11px] text-zinc-500">{hint}</p>
    </button>
  );
}
