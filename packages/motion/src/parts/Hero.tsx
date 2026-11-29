import type { CSSProperties } from "react";
import { Easing, Img, interpolate, useCurrentFrame } from "remotion";

/** A low-poly model that pops in (scale overshoot) and then bobs gently. */
export function Hero({ src, size, start = 0, top = "42%", style }: { src: string; size: number; start?: number; top?: string; style?: CSSProperties }) {
  const frame = useCurrentFrame();
  return (
    <Img
      src={src}
      alt=""
      style={{
        position: "absolute",
        left: "50%",
        top,
        width: size,
        height: size,
        objectFit: "contain",
        marginLeft: -size / 2,
        marginTop: -size / 2,
        filter: "drop-shadow(0 18px 24px rgba(0,0,0,0.55))",
        scale: interpolate(frame - start, [0, 14], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.34, 1.56, 0.64, 1) }),
        translate: `0 ${Math.sin((frame - start) / 9) * 6}px`,
        ...style,
      }}
    />
  );
}
