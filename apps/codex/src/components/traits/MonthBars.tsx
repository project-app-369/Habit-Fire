"use client";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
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
export function monthShort(month: string) {
  return MONTHS[Number(month.slice(5, 7)) - 1] ?? month;
}
/**
 * Month-over-month XP for one trait: one bar per month, the current month shows its
 * projected total as a faint extension so a half-finished month isn't read as a drop.
 */
export function MonthBars({
  months,
  color,
  height = 72,
  showLabels = true,
}: {
  months: {
    month: string;
    xp: number;
    projected?: number;
  }[];
  color: string;
  height?: number;
  showLabels?: boolean;
}) {
  const { t: tx, localeTag } = useLocale();
  const max = Math.max(
    1,
    ...months.map((m) => Math.max(m.xp, m.projected ?? 0)),
  );
  return (
    <div className="flex flex-col gap-1">
      <div
        className="flex items-end gap-1.5"
        style={{ height }}
        role="img"
        aria-label={months
          .map((m) => `${tx(monthShort(m.month))} ${m.xp} XP`)
          .join(", ")}
      >
        {months.map((m, i) => {
          const h = (m.xp / max) * 100;
          const p =
            m.projected != null ? (Math.max(m.projected, m.xp) / max) * 100 : 0;
          return (
            <div
              key={m.month}
              className="relative flex h-full flex-1 items-end"
              title={`${tx(monthShort(m.month))}: ${m.xp} XP${m.projected != null ? ` (on pace for ${m.projected})` : ""}`}
            >
              {m.projected != null && p > h && (
                <span
                  className="absolute inset-x-0 bottom-0 rounded-t-[3px] border border-dashed"
                  style={{ height: `${p}%`, borderColor: color, opacity: 0.45 }}
                />
              )}
              <span
                className="bar-rise relative w-full rounded-t-[3px]"
                style={{
                  height: `${Math.max(h, m.xp > 0 ? 3 : 1.5)}%`,
                  background: m.xp > 0 ? color : "var(--line)",
                  opacity:
                    i === months.length - 1
                      ? 1
                      : 0.55 + (i / months.length) * 0.4,
                  animationDelay: `${i * 40}ms`,
                }}
              />
            </div>
          );
        })}
      </div>
      {showLabels && (
        <div className="flex gap-1.5">
          {months.map((m) => (
            <span
              key={m.month}
              className="flex-1 text-center text-[10px] text-zinc-500"
            >
              {tx(monthShort(m.month))}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
