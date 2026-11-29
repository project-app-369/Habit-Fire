import type { ReactNode } from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { C } from "../theme";

/**
 * Root of every celebration. With `backdrop` it paints the flat app background (Studio, renders);
 * without it the clip is transparent so the app can lay it over the screen. No glow or vignette.
 * The whole clip fades out over its last frames so the overlay can close on onEnded.
 */
export function Stage({ backdrop, children }: { backdrop?: boolean; color?: string; children: ReactNode }) {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  return (
    <AbsoluteFill
      style={{
        overflow: "hidden",
        background: backdrop ? C.bg : undefined,
        opacity: interpolate(frame, [durationInFrames - 10, durationInFrames - 1], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
      }}
    >
      {children}
    </AbsoluteFill>
  );
}
