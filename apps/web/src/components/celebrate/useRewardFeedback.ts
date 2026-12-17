"use client";

import { useCallback, useEffect, useRef } from "react";
import { badgeText } from "@habit-fire/core";
import { useToast } from "@/components/Toasts";
import { useI18n } from "@/lib/i18n";
import { SHOW_COINS } from "@/lib/edition";
import { fireConfetti } from "@/lib/confetti";
import type { CompletionResult } from "@/lib/api";

const metKey = (id: string) => `hf.chapterMet.${id}`;
const boostKey = (date: string, kind: string) => `hf.boost.${date}.${kind}`;

function seen(key: string): boolean {
  try {
    return localStorage.getItem(key) !== null;
  } catch {
    return true; // no storage: stay quiet rather than repeat
  }
}
function mark(key: string) {
  try {
    localStorage.setItem(key, "1");
  } catch {
    /* ignore */
  }
}

/**
 * What a completion earned beyond XP: new badges (with their XP), a chapter whose criteria are now
 * all met (confetti and a congratulation), and the streak boost (once a day). Call with the
 * server's completion result; null / duplicates are ignored.
 */
export function useRewardFeedback() {
  const toast = useToast();
  const { m } = useI18n();
  return useCallback(
    (res: CompletionResult | null | undefined, today?: string) => {
      if (!res || res.duplicate) return;
      for (const b of res.badgesUnlocked ?? []) {
        const name = badgeText(m, b).name;
        toast("achievement", SHOW_COINS ? m.rewards.badgeXpCoins(name, b.rewardXp, b.rewardCoins) : m.rewards.badgeXp(name, b.rewardXp));
      }
      if ((res.badgesUnlocked ?? []).length > 0) fireConfetti({ size: "small" });
      if (res.chapterGoalReached) {
        mark(metKey(res.chapterGoalReached.id));
        toast("achievement", m.rewards.chapterReady(res.chapterGoalReached.title));
        fireConfetti({ size: "big" });
      }
      const boost = res.streakBoost;
      const day = today ?? new Date().toLocaleDateString("en-CA");
      if (boost && !seen(boostKey(day, boost.kind))) {
        mark(boostKey(day, boost.kind));
        toast("xp", m.rewards.boostToast(String(boost.multiplier)));
      }
    },
    [toast, m],
  );
}

/**
 * Confetti and a congratulation the first time a chapter is seen with every criterion met
 * (also when it became met some other way than a completion: a habit added, a reflection written).
 */
export function useChapterMetCelebration(chapter: { id: string; title: string; progress: { met: boolean } } | null | undefined) {
  const toast = useToast();
  const { m } = useI18n();
  const done = useRef<string | null>(null);
  const id = chapter?.id;
  const met = chapter?.progress.met ?? false;
  const title = chapter?.title ?? "";
  useEffect(() => {
    if (!id || !met || done.current === id || seen(metKey(id))) return;
    done.current = id;
    mark(metKey(id));
    toast("achievement", m.rewards.chapterReady(title));
    fireConfetti({ size: "big" });
  }, [id, met, title, toast, m]);
}
