"use client";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import Link from "next/link";
import { getTrait } from "@habit-fire/core";
import { CalendarCheck, Clock, Target, Trophy } from "lucide-react";
import { TraitIcon } from "@/components/art/TraitIcon";
import { AppShell } from "@/components/AppShell";
import { CountUp } from "@/components/motion";
import type { Lens } from "@/components/streaks/FocusMap";
import { DayHistory } from "@/components/streaks/DayHistory";
import { StreakCards } from "@/components/streaks/StreakCards";
import { useToast } from "@/components/Toasts";
import { api, type ActivityData } from "@/lib/api";
export default function StreaksPage() {
  const { t: tx, localeTag } = useLocale();
  const [data, setData] = useState<ActivityData | null>(null);
  const [lens, setLens] = useState<Lens>("none");
  const toast = useToast();
  useEffect(() => {
    api<ActivityData>("/api/activity")
      .then(setData)
      .catch((e) => toast("error", e.message));
  }, [toast]);
  if (!data) {
    return (
      <AppShell>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="skeleton h-36" />
          <div className="skeleton h-36" />
          <div className="skeleton h-36" />
        </div>
        <div className="skeleton h-72" />
      </AppShell>
    );
  }
  const { totals } = data;
  const streakLens =
    lens === "runs" || lens === "weeks" || lens === "months" ? lens : null;
  return (
    <AppShell>
      <StreakCards
        data={data}
        active={streakLens}
        onSelect={(l) => setLens(lens === l ? "none" : l)}
      />

      <DayHistory initial={data} lens={lens} />

      <TraitStreaks streaks={data.streaks.traits} />

      <section className="stagger grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Tile
          icon={<Clock className="h-4 w-4 text-accent" />}
          label={tx("Focus minutes")}
          value={totals.focusMinutes}
        />
        <Tile
          icon={<Target className="h-4 w-4 text-coin" />}
          label={tx("Avg per focus day")}
          value={totals.avgFocusPerFocusDay}
          suffix={tx("min")}
        />
        <Tile
          icon={<CalendarCheck className="h-4 w-4 text-accent" />}
          label={tx("Active days")}
          value={totals.activeDays}
        />
        <Tile
          icon={<Trophy className="h-4 w-4 text-info" />}
          label={
            totals.bestDay ? `Best day · ${totals.bestDay.date}` : "Best day"
          }
          value={totals.bestDay?.focusMinutes ?? 0}
          suffix={tx("min")}
        />
      </section>
    </AppShell>
  );
}
function Tile({
  icon,
  label,
  value,
  suffix,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  suffix?: string;
}) {
  const { t: tx, localeTag } = useLocale();
  return (
    <div className="card lift flex flex-col gap-1 p-3">
      <span className="meta">
        {icon} {label}
      </span>
      <span className="stat-value text-2xl">
        <CountUp value={value} />{" "}
        {suffix && (
          <span className="text-xs font-medium text-zinc-500">{suffix}</span>
        )}
      </span>
    </div>
  );
}
type TraitStreak = ActivityData["streaks"]["traits"][number];
/** One weekly streak per trait: weeks in a row with at least two active days for that trait. */
function TraitStreaks({ streaks }: { streaks: TraitStreak[] }) {
  const { t: tx, localeTag } = useLocale();
  const active = streaks
    .filter((s) => s.longest > 0 || s.thisWeekDays > 0)
    .sort((a, b) => b.current - a.current || b.longest - a.longest);
  if (active.length === 0) return null;
  return (
    <section className="card flex flex-col gap-3 p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="eyebrow">
          <LocaleText text={"Trait streaks"} />
        </h2>
        <Link
          href="/traits"
          className="text-xs text-zinc-400 hover:text-zinc-200"
        >
          <LocaleText text={"Traits"} />
        </Link>
      </div>
      <p className="-mt-1 text-[11px] text-zinc-500">
        <LocaleText text={"Weeks in a row with at least "} />
        {active[0]!.target}
        <LocaleText
          text={
            " active days for each trait. They count toward evolution gates."
          }
        />
      </p>
      <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {active.map((s) => {
          const def = getTrait(s.trait)!;
          return (
            <li
              key={s.trait}
              className="flex items-center gap-3"
              style={{ "--trait": def.color } as CSSProperties}
            >
              <span className="trait-chip h-8 w-8 shrink-0 justify-center">
                <TraitIcon trait={s.trait} size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="truncate text-zinc-100">
                    {<LocaleText text={def.short} />}
                  </span>
                  <span className="shrink-0 text-xs text-zinc-400">
                    <span className="stat-value text-sm text-zinc-100">
                      {s.current}
                    </span>
                    <LocaleText text={" wk \u00B7 best "} />
                    {s.longest}
                  </span>
                </div>
                <div
                  className="mt-1 flex items-end gap-0.5"
                  aria-label={`Last ${s.weeks.length} weeks`}
                >
                  {s.weeks.map((w) => (
                    <span
                      key={w.start}
                      title={`Week of ${w.start}: ${w.activeDays} active day${w.activeDays === 1 ? "" : "s"}`}
                      className="h-2 flex-1 rounded-[2px]"
                      style={{
                        background: w.met
                          ? def.color
                          : w.inProgress
                            ? "transparent"
                            : "var(--line)",
                        border: w.inProgress
                          ? `1px dashed ${def.color}`
                          : undefined,
                        opacity: w.met ? 0.9 : 1,
                      }}
                    />
                  ))}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
