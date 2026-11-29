"use client";

import { Player } from "@remotion/player";
import { FORGE_LOOP, ForgeLoop } from "@habit-fire/motion";

/** The sign-in hero loop. Loaded on demand by ForgeHero so the login page paints without Remotion. */
export default function ForgeLoopPlayer() {
  return (
    <Player
      component={ForgeLoop}
      inputProps={{}}
      durationInFrames={FORGE_LOOP.durationInFrames}
      fps={FORGE_LOOP.fps}
      compositionWidth={FORGE_LOOP.width}
      compositionHeight={FORGE_LOOP.height}
      autoPlay
      loop
      controls={false}
      clickToPlay={false}
      doubleClickToFullscreen={false}
      spaceKeyToPlayOrPause={false}
      acknowledgeRemotionLicense
      style={{ width: "100%", height: "100%" }}
    />
  );
}
