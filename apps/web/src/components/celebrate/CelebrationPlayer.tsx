"use client";

/*
 * Plays one Remotion celebration with @remotion/player. This file (and Remotion itself) is only
 * downloaded the first time something is celebrated: CelebrationProvider loads it with next/dynamic.
 */
import { Player, type PlayerRef } from "@remotion/player";
import { useEffect, useRef } from "react";
import { CELEBRATION, ChapterComplete, Comeback, Evolution, LevelUp, PerfectDay, StreakMilestone, TraitLevelUp } from "@habit-fire/motion";
import { tierName, traitShort } from "@habit-fire/core";
import { useT } from "@/lib/i18n";
import type { Celebration } from "./CelebrationProvider";

/** The current background accent, so clips match the trait colours the app is wearing. */
function accent(): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
  return v || "#8b93ff";
}

export default function CelebrationPlayer({ celebration, onEnded }: { celebration: Celebration; onEnded: () => void }) {
  const ref = useRef<PlayerRef>(null);
  const m = useT();
  const t = m.celebrate;

  useEffect(() => {
    const player = ref.current;
    if (!player) return;
    player.addEventListener("ended", onEnded);
    return () => player.removeEventListener("ended", onEnded);
  }, [onEnded]);

  const common = {
    ref,
    durationInFrames: CELEBRATION.durationInFrames,
    fps: CELEBRATION.fps,
    compositionWidth: CELEBRATION.size,
    compositionHeight: CELEBRATION.size,
    autoPlay: true,
    controls: false,
    clickToPlay: false,
    doubleClickToFullscreen: false,
    spaceKeyToPlayOrPause: false,
    acknowledgeRemotionLicense: true,
    style: { width: "100%", height: "100%" },
  } as const;

  switch (celebration.kind) {
    case "level":
      return (
        <Player
          {...common}
          component={LevelUp}
          inputProps={{
            level: celebration.level,
            color: accent(),
            heading: t.level.title,
            caption: t.level.sub(celebration.level),
          }}
        />
      );
    case "trait":
      return (
        <Player
          {...common}
          component={TraitLevelUp}
          inputProps={{
            trait: celebration.trait,
            level: celebration.level,
            tier: celebration.tier,
            heading: t.trait.title(traitShort(m, celebration.trait), celebration.level),
            caption: m.traits[celebration.trait as keyof typeof m.traits]?.description ?? t.trait.sub,
          }}
        />
      );
    case "evolution":
      return (
        <Player
          {...common}
          component={Evolution}
          inputProps={{
            trait: celebration.trait,
            tier: celebration.tier,
            heading: t.evolution.title(traitShort(m, celebration.trait), tierName(m, celebration.tier)),
            caption: t.evolution.sub,
          }}
        />
      );
    case "perfect":
      return (
        <Player
          {...common}
          component={PerfectDay}
          inputProps={{
            done: celebration.done,
            colors: celebration.colors?.length ? celebration.colors : [accent()],
            heading: t.perfect.title,
            caption: t.perfect.sub(celebration.done),
          }}
        />
      );
    case "streak":
      return (
        <Player
          {...common}
          component={StreakMilestone}
          inputProps={{
            days: celebration.days,
            color: accent(),
            heading: t.streak.title(celebration.days),
            caption: t.streak.sub,
          }}
        />
      );
    case "chapter":
      return (
        <Player
          {...common}
          component={ChapterComplete}
          inputProps={{
            title: celebration.title,
            colors: celebration.colors?.length ? celebration.colors : [accent()],
            heading: t.chapter.title,
          }}
        />
      );
    case "comeback":
      return (
        <Player
          {...common}
          component={Comeback}
          inputProps={{
            daysAway: celebration.daysAway,
            count: celebration.count,
            color: accent(),
            heading: t.comeback.title,
            caption: t.comeback.sub(celebration.count),
          }}
        />
      );
  }
}
