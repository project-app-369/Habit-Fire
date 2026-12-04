"use client";
import { memo, useMemo, useRef, type CSSProperties } from "react";
import { Check, Flame, Plus, CalendarCheck } from "lucide-react";
import { addDays, diffDays, effortBaseXp, isHabitDueOn } from "@habit-fire/core";
import type { Habit } from "@/lib/api";
import { useTraitCatalog } from "@/components/traits/TraitCatalog";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { ItemIcon } from "@/components/ui/IconPicker";
import { TraitIcon } from "@/components/art/TraitIcon";
import { DotHeatmap, type DotValue } from "@/components/streaks/DotHeatmap";

export const HabitTile = memo(function HabitTile({
  habit: h,
  awardedXp,
  layout,
  from,
  to,
  today,
  completionDates,
  done,
  scheduled,
  pending,
  onOpen,
  onCheck,
}: {
  habit: Habit;
  awardedXp?:number|null;
  layout: string;
  from: string;
  to: string;
  today: string;
  completionDates: string;
  done: boolean;
  scheduled: boolean;
  pending: boolean;
  onOpen: (habit: Habit, trigger: HTMLButtonElement | null) => void;
  onCheck: (habit: Habit) => void;
}) {
  const { t } = useLocale();
  const { getTrait } = useTraitCatalog();
  const opener = useRef<HTMLButtonElement>(null);
  const renders = useRef(0);
  renders.current += 1;
  const dates = useMemo(
    () => (completionDates ? completionDates.split(",") : []),
    [completionDates],
  );
  const values = useMemo(() => {
    if (layout === "list") return new Map<string, DotValue>();
    const completed = new Set(dates);
    return new Map<string, DotValue>(
      Array.from({ length: diffDays(from, to) + 1 }, (_, i) => {
        const date = addDays(from, i);
        return [
          date,
          {
            value: completed.has(date) ? 1 : 0,
            rest:
              !isHabitDueOn(h.frequencyRule, date) ||
              date < h.createdAt.slice(0, 10),
            detail: t(
              completed.has(date)
                ? "Completed"
                : date > today
                  ? "Upcoming"
                  : isHabitDueOn(h.frequencyRule, date) &&
                      date >= h.createdAt.slice(0, 10)
                    ? "Not completed"
                    : "Rest day",
            ),
          },
        ];
      }),
    );
  }, [layout, from, to, dates, today, h.frequencyRule, h.createdAt, t]);
  const checkLabel = done
    ? "Undo today's check-in"
    : h.trackingType === "binary"
      ? "Check in today"
      : "Log progress";
  const periodDays = [...values.entries()].filter(
    ([date, value]) => date <= today && !value.rest,
  );
  const completedDays = periodDays.filter(
    ([, value]) => value.value > 0,
  ).length;
  const percent = periodDays.length
    ? Math.round((completedDays / periodDays.length) * 100)
    : 0;
  return (
    <li
      className={`card habit-tile ${done ? "is-done" : ""}`}
      style={
        {
          "--habit-color": getTrait(h.traits[0])?.color ?? "#70c5b0",
        } as CSSProperties
      }
      data-render-revision={
        process.env.NODE_ENV === "development" ? renders.current : undefined
      }
      aria-busy={pending}
      onClick={(e) => {
        if (!(e.target as HTMLElement).closest("button, .dot-history-viewport"))
          onOpen(h, opener.current);
      }}
    >
      <div className="habit-tile-heading">
        <button
          ref={opener}
          type="button"
          className="habit-open"
          onClick={() => onOpen(h, opener.current)}
          aria-label={`${t("Habit details")}: ${h.title}`}
        >
          {layout !== "list" && (
            <span className="habit-tile-icon">
              {h.icon ? <ItemIcon icon={h.icon} /> : <TraitIcon trait={h.traits[0] ?? "focus"} size={18} />}
            </span>
          )}
          <span className="habit-title-stack">
            <span className="habit-tile-title">{h.title}</span>
            {(
              <span
                className="habit-tile-streak"
                title={`${h.currentHabitStreak} ${t("day streak")}`}
              >
                <Flame size={12} aria-hidden />
                {h.currentHabitStreak} <span className="habit-inline-xp">+{awardedXp ?? effortBaseXp(h.effort as import("@habit-fire/core").Effort)} XP</span>
              </span>
            )}
          </span>
        </button>
        {layout !== "list" && (
          <button
            type="button"
            disabled={pending || !scheduled || h.isArchived}
            className={`habit-check ${done ? "is-done" : ""}`}
            aria-label={`${t(checkLabel)}: ${h.title}`}
            aria-pressed={
              h.trackingType === "binary" || done ? done : undefined
            }
            title={t(!scheduled ? "Not scheduled today" : checkLabel)}
            onClick={() => onCheck(h)}
          >
            {done ? (
              <Check size={20} />
            ) : h.trackingType === "binary" ? (
              <span className="habit-check-empty" />
            ) : (
              <Plus size={20} />
            )}
          </button>
        )}
      </div>
      {layout !== "list" && (
        <DotHeatmap
          from={from}
          to={to}
          today={today}
          values={values}
          scroll
          label={`${t("Habit history")}: ${h.title}`}
        />
      )}
      {layout !== "list" && (
        <div className="p-habit-stats">
          <span title={t("Completed")}>{percent}%</span>
          <span
            title={t("Active days")}
            aria-label={`${t("Active days")}: ${completedDays}`}
          >
            <CalendarCheck size={14} aria-hidden />
            {completedDays}
          </span>
        </div>
      )}
      <span className="sr-only" role="status">
        {pending ? t("Saving…") : ""}
      </span>
    </li>
  );
});
