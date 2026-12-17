"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { getTrait, tierName, traitName } from "@habit-fire/core";
import { Sheet } from "@/components/Sheet";
import { TraitEmblem } from "@/components/art/TraitIcon";
import { ItemIcon } from "@/components/ui/IconPicker";
import { MonthBars } from "@/components/traits/MonthBars";
import { TrendBadge } from "@/components/traits/TrendBadge";
import type { TraitInfo } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { traitColor } from "@/lib/palette";

/** Months of history shown in the trend chart. */
const MONTHS = 6;

/**
 * Statistics for one trait, opened from its icon on the radar: level and tier, total XP,
 * month-by-month trend, recent activity and the habits and tasks that train it.
 */
export function TraitStatsSheet({ trait, onClose }: { trait: TraitInfo | null; onClose: () => void }) {
  const { m, fmt } = useI18n();
  const def = trait ? getTrait(trait.key) : null;
  const color = trait ? traitColor(trait.key) : undefined;
  return (
    <Sheet
      open={Boolean(trait)}
      onClose={onClose}
      variant="dialog"
      title={
        trait && (
          <span className="flex items-center gap-2">
            <TraitEmblem trait={trait.key} tier={trait.tier} size={32} locked={trait.xp === 0} />
            <span className="truncate text-base text-zinc-100">{traitName(m, trait.key)}</span>
          </span>
        )
      }
    >
      {trait && def && (
        <div className="grid gap-4 pb-1" style={{ "--meter-color": color, "--trait": color } as CSSProperties}>
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-sm text-zinc-200">
                {m.common.level(trait.level.level)} · {tierName(m, trait.tier)}
              </p>
              <TrendBadge trend={trait.trend} compact />
            </div>
            <div className="meter mt-1.5">
              <div className="bar-fill meter-fill" style={{ width: `${Math.round(trait.level.progress * 100)}%` }} />
            </div>
            <p className="mt-1 text-[11px] tabular-nums text-zinc-500">{m.traitsPage.xpTotal(trait.xp)}</p>
          </div>

          <div className="flex flex-col gap-2">
            <h3 className="meta">{m.traitsPage.monthByMonth}</h3>
            <MonthBars months={trait.months.slice(-MONTHS)} color={color!} />
            <p className="text-[11px] tabular-nums text-zinc-500">{m.traitsPage.last30Line(trait.trend.last30, trait.trend.prev30)}</p>
          </div>

          {trait.evidence.completions > 0 && (
            <div>
              <h3 className="meta">{m.traitsPage.evidence}</h3>
              <ul className="mt-1.5 grid gap-1">
                {trait.evidence.recent.map((r, i) => (
                  <li key={`${r.date}-${i}`} className="flex items-center gap-2 text-xs text-zinc-400">
                    <span className="w-16 shrink-0 tabular-nums text-zinc-500">{fmt.dayMonth(r.date)}</span>
                    {r.icon && <ItemIcon icon={r.icon} className="text-sm" />}
                    <span className="min-w-0 flex-1 truncate text-zinc-300">{r.title}</span>
                    <span className="shrink-0 tabular-nums text-[color:var(--trait)]">+{r.xp}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {trait.trainedBy.length > 0 && (
            <div>
              <h3 className="meta">{m.traitsPage.trainedBy}</h3>
              <ul className="mt-1.5 flex flex-wrap gap-1.5">
                {trait.trainedBy.map((x) => (
                  <li key={`${x.kind}:${x.id}`}>
                    <Link
                      href={x.kind === "habit" ? "/habits" : "/tasks"}
                      className="flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-xs text-zinc-300 hover:border-zinc-500"
                    >
                      {x.icon && <ItemIcon icon={x.icon} className="text-sm" />}
                      {x.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}
