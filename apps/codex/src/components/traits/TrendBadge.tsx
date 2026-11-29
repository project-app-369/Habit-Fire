"use client";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Minus,
  Sparkle,
} from "lucide-react";
export interface Trend {
  direction: string;
  change: number | null;
}
const LABEL: Record<string, string> = {
  up: "Rising",
  down: "Easing",
  flat: "Steady",
  new: "New",
  idle: "Quiet",
};
/** 30-day trend vs the 30 days before: arrow, word and percentage. */
export function TrendBadge({
  trend,
  compact = false,
}: {
  trend: Trend;
  compact?: boolean;
}) {
  const { t: tx, localeTag } = useLocale();
  const Icon =
    trend.direction === "up"
      ? ArrowUpRight
      : trend.direction === "down"
        ? ArrowDownRight
        : trend.direction === "new"
          ? Sparkle
          : trend.direction === "flat"
            ? ArrowRight
            : Minus;
  const pct =
    trend.change != null && trend.direction !== "flat"
      ? `${trend.change > 0 ? "+" : ""}${Math.round(trend.change * 100)}%`
      : null;
  return (
    <span
      className={`trend trend-${trend.direction}`}
      title={tx("Last 30 days vs the 30 days before")}
    >
      <Icon className="h-3.5 w-3.5" />
      {!compact && <span>{tx(LABEL[trend.direction] ?? trend.direction)}</span>}
      {pct && <span className="tabular-nums">{pct}</span>}
    </span>
  );
}
