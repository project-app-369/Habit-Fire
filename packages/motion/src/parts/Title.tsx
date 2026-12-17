import { ease } from "../easing";
import { interpolate, useCurrentFrame } from "remotion";
import { C, DISPLAY_FONT, BODY_FONT } from "../theme";

/** Headline that rises in with a little overshoot, plus an optional sub line. Flat, no glow. */
export function Title({ text, sub, start = 8, color = C.text, size = 60 }: { text: string; sub?: string; start?: number; color?: string; size?: number }) {
  const frame = useCurrentFrame();
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: "12%", textAlign: "center", padding: "0 24px" }}>
      <div
        style={{
          fontFamily: DISPLAY_FONT,
          fontWeight: 700,
          fontSize: size,
          letterSpacing: -0.5,
          // Room for stacked Vietnamese tone marks (e.g. "Ấ", "Ỗ").
          lineHeight: 1.25,
          color,
          opacity: interpolate(frame - start, [0, 6], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
          translate: `0 ${interpolate(frame - start, [0, 12], [36, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease("spring") })}px`,
        }}
      >
        {text}
      </div>
      {sub && (
        <div
          style={{
            marginTop: 8,
            fontFamily: BODY_FONT,
            fontWeight: 600,
            fontSize: size * 0.4,
            lineHeight: 1.4,
            color: C.muted,
            opacity: interpolate(frame - start - 8, [0, 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
          }}
        >
          {sub}
        </div>
      )}
    </div>
  );
}
