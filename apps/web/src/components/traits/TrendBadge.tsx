"use client";

import { ArrowDownRight, ArrowRight, ArrowUpRight, Minus, Sparkle } from "lucide-react";
import { useT } from "@/lib/i18n";

export interface Trend {
  direction: string;
  change: number | null;
}

/** Trend arrow, word and percentage (by default the last 30 days vs the 30 days before). */
export function TrendBadge({ trend, compact = false, title }: { trend: Trend; compact?: boolean; title?: string }) {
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
    <span className={`trend trend-${trend.direction}`} title={title ?? m.trend.tooltip}>
      <Icon className="h-3.5 w-3.5" />
      {!compact && <span>{label}</span>}
      {pct && <span className="tabular-nums">{pct}</span>}
    </span>
  );
}
