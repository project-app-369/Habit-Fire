import { Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { C } from "../theme";

/** Light rays that fan out behind the hero art and slowly turn. */
export function Rays({ color = C.gold, start = 0, rays = 12 }: { color?: string; start?: number; rays?: number }) {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const r = Math.max(width, height) * 0.75;
  return (
    <svg
      width={width}
      height={height}
      viewBox={`${-width / 2} ${-height / 2} ${width} ${height}`}
      aria-hidden
      style={{
        position: "absolute",
        inset: 0,
        opacity: interpolate(frame - start, [0, 10, 60], [0, 0.32, 0.16], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
        rotate: `${interpolate(frame - start, [0, 90], [0, 40])}deg`,
        scale: interpolate(frame - start, [0, 14], [0.2, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.16, 1, 0.3, 1) }),
      }}
    >
      <defs>
        <radialGradient id="ray-fade">
          <stop offset="0" stopColor={color} stopOpacity="0.9" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </radialGradient>
      </defs>
      {Array.from({ length: rays }, (_, i) => {
        const a = (i / rays) * Math.PI * 2;
        const w = Math.PI / rays / 2.2;
        const p1 = [Math.cos(a - w) * r, Math.sin(a - w) * r];
        const p2 = [Math.cos(a + w) * r, Math.sin(a + w) * r];
        return <polygon key={i} points={`0,0 ${p1[0]},${p1[1]} ${p2[0]},${p2[1]}`} fill="url(#ray-fade)" />;
      })}
    </svg>
  );
}

/** One expanding ring, like heat leaving the forge. */
export function Shockwave({ color = C.ember, start = 0, duration = 22 }: { color?: string; start?: number; duration?: number }) {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const size = width * 0.9;
  return (
    <div
      aria-hidden
      style={{
        position: "absolute",
        left: "50%",
        top: "50%",
        width: size,
        height: size,
        marginLeft: -size / 2,
        marginTop: -size / 2,
        borderRadius: "50%",
        border: `6px solid ${color}`,
        boxShadow: `0 0 40px ${color}`,
        opacity: interpolate(frame - start, [0, 4, duration], [0, 0.9, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
        scale: interpolate(frame - start, [0, duration], [0.15, 1.1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.16, 1, 0.3, 1) }),
      }}
    />
  );
}

/** Soft radial glow under the art. */
export function Glow({ color = C.ember, intensity = 0.45 }: { color?: string; intensity?: number }) {
  return (
    <div
      aria-hidden
      style={{
        position: "absolute",
        inset: 0,
        background: `radial-gradient(circle at 50% 52%, ${color}${Math.round(intensity * 255).toString(16).padStart(2, "0")} 0%, transparent 55%)`,
      }}
    />
  );
}
