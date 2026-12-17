"use client";

import { BADGE_XP_BY_RANK, CHAPTER_REWARD_XP, effortBaseXp } from "@habit-fire/core";
import { Zap } from "lucide-react";
import { useI18n } from "@/lib/i18n";

/** "How XP works": the rules the server pays by (core rhythm.ts and xpRules.ts), kept in one short card. */
export function XpRulesCard({ minimumVersion = false }: { minimumVersion?: boolean }) {
  const { m } = useI18n();
  const r = m.rewards;
  const rows = [
    r.rulesBase(effortBaseXp("easy"), effortBaseXp("medium"), effortBaseXp("hard"), effortBaseXp("intense")),
    r.rulesRhythm,
    r.rulesMomentum,
    ...(minimumVersion ? [r.rulesMinimum] : []),
    r.rulesWeek,
    r.rulesMonth,
    r.rulesNoStack,
    r.rulesChapter(CHAPTER_REWARD_XP),
    r.rulesBadges(BADGE_XP_BY_RANK[0]!, BADGE_XP_BY_RANK[1]!, BADGE_XP_BY_RANK[2]!, BADGE_XP_BY_RANK[3]!),
    r.rulesQuests,
  ];
  return (
    <details className="card xp-rules p-4">
      <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
        <Zap className="h-4 w-4 text-[#f5b014]" strokeWidth={2.4} />
        {r.rulesTitle}
      </summary>
      <p className="mt-2 text-xs text-zinc-500">{r.rulesIntro}</p>
      <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 text-sm text-zinc-300">
        {rows.map((row) => (
          <li key={row}>{row}</li>
        ))}
      </ul>
    </details>
  );
}
