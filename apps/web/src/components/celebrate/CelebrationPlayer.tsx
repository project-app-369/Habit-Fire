"use client";

/*
 * Plays one Remotion celebration with @remotion/player. This file (and Remotion itself) is only
 * downloaded the first time something is celebrated: CelebrationProvider loads it with next/dynamic.
 */
import { Player, type PlayerRef } from "@remotion/player";
import { useEffect, useRef } from "react";
import { BossDefeated, CELEBRATION, LevelUp, PerfectDay, StreakMilestone } from "@habit-fire/motion";
import type { Celebration } from "./CelebrationProvider";

export default function CelebrationPlayer({ celebration, onEnded }: { celebration: Celebration; onEnded: () => void }) {
  const ref = useRef<PlayerRef>(null);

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
      return <Player {...common} component={LevelUp} inputProps={{ level: celebration.level }} />;
    case "boss":
      return <Player {...common} component={BossDefeated} inputProps={{ bossKey: celebration.bossKey, bossName: celebration.bossName }} />;
    case "perfect":
      return <Player {...common} component={PerfectDay} inputProps={{ done: celebration.done }} />;
    case "streak":
      return <Player {...common} component={StreakMilestone} inputProps={{ days: celebration.days }} />;
  }
}
