import type { ReactNode } from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { C } from "../theme";

/**
 * Root of every celebration. With `backdrop` it paints the forge background (Studio, renders);
 * without it the clip is transparent so the app can lay it over the current screen.
 * The whole clip fades out over its last frames so the overlay can close on onEnded.
 */
export function Stage({ backdrop, children }: { backdrop?: boolean; children: ReactNode }) {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  return (
    <AbsoluteFill
      style={{
        overflow: "hidden",
        background: backdrop ? `radial-gradient(circle at 50% 60%, #1d1410 0%, ${C.obsidian} 70%)` : undefined,
        // Over the app there is no frame: feather the edges so rays never end in a hard square.
        maskImage: backdrop ? undefined : "radial-gradient(circle at 50% 50%, #000 52%, transparent 71%)",
        WebkitMaskImage: backdrop ? undefined : "radial-gradient(circle at 50% 50%, #000 52%, transparent 71%)",
        opacity: interpolate(frame, [durationInFrames - 10, durationInFrames - 1], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
      }}
    >
      {children}
    </AbsoluteFill>
  );
}
