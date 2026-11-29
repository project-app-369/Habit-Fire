import { Easing, interpolate, useCurrentFrame } from "remotion";
import { C, DISPLAY_FONT, BODY_FONT } from "../theme";

/** Pixel-font headline that drops in with a little overshoot, plus an optional sub line. */
export function Title({ text, sub, start = 8, color = C.gold, size = 64 }: { text: string; sub?: string; start?: number; color?: string; size?: number }) {
  const frame = useCurrentFrame();
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: "13%", textAlign: "center" }}>
      <div
        style={{
          fontFamily: DISPLAY_FONT,
          fontWeight: 700,
          fontSize: size,
          letterSpacing: 2,
          color,
          textShadow: `0 0 24px ${color}aa, 4px 4px 0 #000`,
          opacity: interpolate(frame - start, [0, 6], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
          translate: `0 ${interpolate(frame - start, [0, 12], [40, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.34, 1.56, 0.64, 1) })}px`,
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
            fontSize: size * 0.36,
            color: C.text,
            opacity: interpolate(frame - start - 8, [0, 8], [0, 0.9], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
          }}
        >
          {sub}
        </div>
      )}
    </div>
  );
}
