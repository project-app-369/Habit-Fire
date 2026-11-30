"use client";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
import { CalendarDays, CalendarRange, Flag, Shield } from "lucide-react";
import type { ActivityData } from "@/lib/api";
import { CountUp, ProgressRing } from "@/components/motion";
import { C } from "@/lib/palette";
export type StreakLens = "runs" | "weeks" | "months";
type Period = ActivityData["streaks"]["weekly"]["periods"][number];
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
function periodLabel(p: Period, unit: "week" | "month") {
  const [, m, d] = p.start.split("-").map(Number);
  return unit === "week"
    ? `Week of ${MONTHS[m! - 1]} ${d}`
    : `${MONTHS[m! - 1]} ${p.start.slice(0, 4)}`;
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
  const { t: tx, localeTag } = useLocale();
  const { daily, weekly, monthly } = data.streaks;
  const today = data.days.at(-1);
  const todayRatio =
    today && today.dueCount > 0
      ? today.completedCount / today.dueCount
      : today?.completedCount
        ? 1
        : 0;
  return (
    <section className="stagger grid gap-3 sm:grid-cols-3">
      <Card
        active={active === "runs"}
        onClick={() => onSelect("runs")}
        icon={<Flag className="h-4 w-4 text-accent" />}
        title={tx("Daily streak")}
        value={daily.current}
        unit={daily.current === 1 ? "day" : "days"}
        best={daily.longest}
        ring={{
          value: todayRatio,
          label: `${Math.round(todayRatio * 100)}%`,
          color: C.accent,
        }}
        hint={
          <span className="flex items-center gap-1">
            <Shield className="h-3.5 w-3.5 text-info" />{" "}
            {tx("{count} shields left · ring = today", {
              count: daily.shields,
            })}
          </span>
        }
      />
      <Card
        active={active === "weeks"}
        onClick={() => onSelect("weeks")}
        icon={<CalendarRange className="h-4 w-4 text-coin" />}
        title={tx("Weekly streak")}
        value={weekly.current}
        unit={weekly.current === 1 ? "week" : "weeks"}
        best={weekly.longest}
        ring={{
          value: weekly.currentPeriod.activeDays / weekly.target,
          label: `${weekly.currentPeriod.activeDays}/${weekly.target}`,
          color: C.coin,
        }}
        hint={
          <span>
            {tx("Goal: {count} active days a week", { count: weekly.target })}
          </span>
        }
        periods={weekly.periods.slice(-12)}
        unitKey="week"
      />
      <Card
        active={active === "months"}
        onClick={() => onSelect("months")}
        icon={<CalendarDays className="h-4 w-4 text-info" />}
        title={tx("Monthly streak")}
        value={monthly.current}
        unit={monthly.current === 1 ? "month" : "months"}
        best={monthly.longest}
        ring={{
          value: monthly.currentPeriod.activeDays / monthly.target,
          label: `${monthly.currentPeriod.activeDays}/${monthly.target}`,
          color: C.info,
        }}
        hint={
          <span>
            {tx("Goal: {count} active days a month", { count: monthly.target })}
          </span>
        }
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
  title: string;
  value: number;
  unit: string;
  best: number;
  ring: {
    value: number;
    label: string;
    color: string;
  };
  hint: React.ReactNode;
  periods?: Period[];
  unitKey?: "week" | "month";
}) {
  const { t: tx, localeTag } = useLocale();
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`card lift flex flex-col gap-3 p-4 text-left ${active ? "card-active" : ""}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="eyebrow">
            {icon} {title}
          </p>
          <p className="mt-1 flex items-center gap-1.5">
            <CountUp value={value} className="stat-value text-4xl" />
            <span className="text-sm text-zinc-400">{tx(unit)}</span>
          </p>
          <p className="text-[11px] text-zinc-500">
            <LocaleText text={"Best "} />
            {best}
          </p>
        </div>
        <ProgressRing value={ring.value} color={ring.color}>
          {<LocaleText text={ring.label} />}
        </ProgressRing>
      </div>
      {periods && unitKey && (
        <div
          className="flex items-end gap-1"
          aria-label={`Last ${periods.length} ${unitKey}s`}
        >
          {periods.map((p, i) => (
            <span
              key={p.start}
              title={`${periodLabel(p, unitKey)}: ${p.activeDays}/${p.target} active days${p.inProgress ? " (in progress)" : ""}`}
              className="animate-rise flex-1 rounded-sm"
              style={{
                animationDelay: `${200 + i * 35}ms`,
                height: `${8 + Math.min(1, p.activeDays / p.target) * 16}px`,
                background: p.met
                  ? ring.color
                  : p.inProgress
                    ? "transparent"
                    : C.line,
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
