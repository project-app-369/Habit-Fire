"use client";

import { ArrowDownRight, ArrowRight, ArrowUpRight, Minus, Sparkle } from "lucide-react";
import { useT } from "@/lib/i18n";

export interface Trend {
  direction: string;
  change: number | null;
}

/** 30-day trend vs the 30 days before: arrow, word and percentage. */
export function TrendBadge({ trend, compact = false }: { trend: Trend; compact?: boolean }) {
  const m = useT();
  const label = (m.trend as Record<string, string>)[trend.direction] ?? trend.direction;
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
  const pct = trend.change != null && trend.direction !== "flat" ? `${trend.change > 0 ? "+" : ""}${Math.round(trend.change * 100)}%` : null;
  return (
    <span className={`trend trend-${trend.direction}`} title={m.trend.tooltip}>
      <Icon className="h-3.5 w-3.5" />
      {!compact && <span>{label}</span>}
      {pct && <span className="tabular-nums">{pct}</span>}
    </span>
  );
}
