"use client";
import { memo, useMemo, useRef } from "react";
import { Check, Flame, Plus } from "lucide-react";
import { addDays, diffDays, isHabitDueOn } from "@habit-fire/core";
import type { Habit } from "@/lib/api";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { ItemIcon } from "@/components/ui/IconPicker";
import { TraitChips } from "@/components/traits/TraitPicker";
import { DotHeatmap, type DotValue } from "@/components/streaks/DotHeatmap";

export const HabitTile = memo(function HabitTile({
  habit: h,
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
  const opener = useRef<HTMLButtonElement>(null);
  const renders = useRef(0);
  renders.current += 1;
  const dates = useMemo(
    () => (completionDates ? completionDates.split(",") : []),
    [completionDates],
  );
  const values = useMemo(() => {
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
                  : isHabitDueOn(h.frequencyRule, date)
                    ? "Not completed"
                    : "Rest day",
            ),
          },
        ];
      }),
    );
  }, [from, to, dates, today, h.frequencyRule, h.createdAt, t]);
  const checkLabel = done
    ? "Undo today's check-in"
    : h.trackingType === "binary"
      ? "Check in today"
      : "Log progress";
  return (
    <li
      className="card habit-tile"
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
          {layout !== "list" && <ItemIcon icon={h.icon} />}
          <span className="min-w-0 break-words text-left font-medium">
            {h.title}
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
        <>
          <TraitChips traits={h.traits} showNames />
          <p className="habit-row-meta">
            <span>
              <Flame size={14} aria-hidden />
              {h.currentHabitStreak} {t("day streak")}
            </span>
            <span>
              {dates.length} {t("check-ins")}
            </span>
          </p>
          <DotHeatmap
            from={from}
            to={to}
            today={today}
            values={values}
            scroll
            label={`${t("Habit history")}: ${h.title}`}
          />
        </>
      )}
      <span className="sr-only" role="status">
        {pending ? t("Saving…") : ""}
      </span>
    </li>
  );
});
