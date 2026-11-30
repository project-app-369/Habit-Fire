"use client";
import { Player } from "@remotion/player";
import { spring, useCurrentFrame, useVideoConfig } from "remotion";
function ChapterArc({ progress }: { progress: number }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({
    frame,
    fps,
    config: { damping: 200 },
    durationInFrames: 28,
  });
  return (
    <svg viewBox="0 0 360 330" width="100%" height="100%">
      <circle
        cx="180"
        cy="165"
        r="84"
        fill="none"
        stroke="var(--ink-accent,var(--accent))"
        strokeWidth="2.5"
        pathLength="1"
        strokeDasharray={`${progress * p} 1`}
        transform="rotate(-90 180 165)"
      />
    </svg>
  );
}
export default function ChapterArcPlayer({ progress }: { progress: number }) {
  return (
    <Player
      component={ChapterArc}
      inputProps={{ progress }}
      compositionWidth={360}
      compositionHeight={330}
      durationInFrames={32}
      fps={60}
      autoPlay
      controls={false}
      clickToPlay={false}
      doubleClickToFullscreen={false}
      spaceKeyToPlayOrPause={false}
      acknowledgeRemotionLicense
      style={{ width: "100%", height: "100%" }}
    />
  );
}
