"use client";
import { Player } from "@remotion/player";
import { spring, useCurrentFrame, useVideoConfig } from "remotion";
function SavedScene() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({
    frame,
    fps,
    config: { damping: 18 },
    durationInFrames: 30,
  });
  return (
    <svg viewBox="0 0 80 80" width="100%" height="100%">
      <g
        style={{
          transformOrigin: "40px 40px",
          transform: `scale(${0.7 + p * 0.3})`,
          opacity: Math.min(1, p),
        }}
      >
        <circle cx="40" cy="40" r="29" fill="var(--heat-0)" />
        <path
          d="m26 40 9 9 20-20"
          fill="none"
          stroke="var(--ink-accent,var(--accent))"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength="1"
          strokeDasharray={`${Math.min(1, p)} 1`}
        />
      </g>
    </svg>
  );
}
export default function ReflectionSaved() {
  return (
    <Player
      component={SavedScene}
      compositionWidth={80}
      compositionHeight={80}
      durationInFrames={36}
      fps={60}
      autoPlay
      controls={false}
      clickToPlay={false}
      doubleClickToFullscreen={false}
      spaceKeyToPlayOrPause={false}
      acknowledgeRemotionLicense
      style={{ width: 64, height: 64 }}
    />
  );
}
