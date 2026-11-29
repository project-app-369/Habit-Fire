import { random, useCurrentFrame, useVideoConfig } from "remotion";
import { C } from "../theme";

/**
 * Pixel embers drifting up from the bottom. Positions come from seeded random() so every
 * render (Player or CLI) draws the same frame. `loop` makes frame 0 and the last frame match.
 */
export function Embers({ count = 18, seed = "embers", color = C.ember, loop = false }: { count?: number; seed?: string; color?: string; loop?: boolean }) {
  const frame = useCurrentFrame();
  const { width, height, durationInFrames } = useVideoConfig();
  return (
    <svg width={width} height={height} style={{ position: "absolute", inset: 0 }} aria-hidden>
      {Array.from({ length: count }, (_, i) => {
        const x0 = random(`${seed}-x-${i}`) * width;
        const size = 3 + Math.round(random(`${seed}-s-${i}`) * 4);
        const offset = random(`${seed}-o-${i}`);
        // Cycles per composition: whole numbers keep a looping clip seamless.
        const cycles = loop ? 1 + Math.floor(random(`${seed}-c-${i}`) * 2) : 1.2 + random(`${seed}-c-${i}`);
        const t = (frame / durationInFrames) * cycles + offset;
        const p = t - Math.floor(t);
        const y = height * (1.05 - p * 1.1);
        const sway = Math.sin((p * 2 + offset) * Math.PI * 2) * 14;
        const fade = Math.sin(p * Math.PI);
        const hot = i % 4 === 0 ? C.gold : color;
        return <rect key={i} x={x0 + sway} y={y} width={size} height={size} fill={hot} opacity={fade * 0.85} />;
      })}
    </svg>
  );
}
