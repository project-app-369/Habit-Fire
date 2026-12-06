"use client";

import { useState, type CSSProperties } from "react";
import { ChevronDown } from "lucide-react";
import { TRAITS, badgeText, traitShort } from "@habit-fire/core";
import { Emblem, RANK_COLORS } from "@/components/art/TraitIcon";
import { useI18n } from "@/lib/i18n";
import { SHOW_COINS } from "@/lib/edition";
import { traitColor } from "@/lib/palette";
import type { ProfileData } from "@/lib/api";

type Badge = ProfileData["badges"][number];

/** Every badge: milestones with their XP reward (and coins where the edition has them), then one row per trait for evolution badges. */
export function BadgeWall({ badges }: { badges: Badge[] }) {
  const { m, fmt } = useI18n();
  const r = m.rewards;
  // Earned first (newest on top), then the rest in catalog order.
  const milestones = badges
    .filter((b) => b.group !== "trait")
    .map((b, i) => ({ b, i }))
    .sort((x, y) => Number(!!y.b.unlockedAt) - Number(!!x.b.unlockedAt) || (x.b.unlockedAt && y.b.unlockedAt ? y.b.unlockedAt.localeCompare(x.b.unlockedAt) : x.i - y.i))
    .map(({ b }) => b);
  // Show the newest few; the long tail of locked milestones folds away so the profile is not one endless wall.
  const [showAll, setShowAll] = useState(false);
  const PREVIEW = 6;
  const shown = showAll ? milestones : milestones.slice(0, PREVIEW);
  const evolution = badges.filter((b) => b.group === "trait");
  const earned = badges.filter((b) => b.unlockedAt).length;
  return (
    <section className="card flex flex-col gap-4 p-4" aria-label={r.badgesTitle(earned, badges.length)}>
      <h2 className="eyebrow">{r.badgesTitle(earned, badges.length)}</h2>
      <div className="flex flex-col gap-2">
        <h3 className="meta">{r.badgesAll}</h3>
        <ul className="stagger grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((b) => {
            const text = badgeText(m, b);
            return (
              <li key={b.key} className={`flex items-center gap-3 rounded-lg border border-line p-2.5 ${b.unlockedAt ? "" : "opacity-60"}`}>
                <Emblem glyph={b.glyph} tier={b.rank} color={RANK_COLORS[b.rank] ?? RANK_COLORS[0]} size={44} locked={!b.unlockedAt} />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{text.name}</span>
                  <span className="block text-xs text-zinc-500">
                    {SHOW_COINS ? r.badgeRewardCoins(text.description, b.rewardXp, b.rewardCoins) : r.badgeReward(text.description, b.rewardXp)}
                  </span>
                  {b.unlockedAt && <span className="block text-[11px] text-zinc-500">{fmt.dayMonth(b.unlockedAt)}</span>}
                </span>
              </li>
            );
          })}
        </ul>
        {milestones.length > PREVIEW && (
          <button
            type="button"
            className="btn btn-ghost self-center px-3 py-1.5 text-xs"
            aria-expanded={showAll}
            aria-label={r.badgesAll}
            onClick={() => setShowAll((v) => !v)}
          >
            {!showAll && <span className="tabular-nums">+{milestones.length - PREVIEW}</span>}
            <ChevronDown className={`h-4 w-4 transition-transform ${showAll ? "rotate-180" : ""}`} />
          </button>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="meta">{r.badgesEvolution}</h3>
        <ul className="grid gap-2 sm:grid-cols-2">
          {TRAITS.map((def) => {
            const mine = evolution.filter((b) => b.trait === def.key).sort((a, b) => a.rank - b.rank);
            return (
              <li key={def.key} className="flex items-center gap-2 rounded-lg border border-line px-2.5 py-2" style={{ "--trait": traitColor(def.key) } as CSSProperties}>
                <span className="w-20 shrink-0 text-xs" style={{ color: "var(--trait)" }}>
                  {traitShort(m, def.key)}
                </span>
                <span className="flex flex-1 items-center justify-between gap-1">
                  {mine.map((b) => (
                    <span key={b.key} title={`${badgeText(m, b).name}${b.unlockedAt ? "" : m.profile.locked}`}>
                      <Emblem glyph={def.key} tier={b.rank} color={traitColor(def.key)} size={30} locked={!b.unlockedAt} />
                    </span>
                  ))}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
