import { Easing, interpolate, random, useCurrentFrame, useVideoConfig } from "remotion";
import { C } from "../theme";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** Thin concentric rings that expand once from the centre: a clean "pulse", no glow. */
export function Rings({ color = C.accent, start = 0, count = 3 }: { color?: string; start?: number; count?: number }) {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  return (
    <>
      {Array.from({ length: count }, (_, i) => {
        const t = frame - start - i * 5;
        const size = width * 0.95;
        return (
          <div
            key={i}
            aria-hidden
            style={{
              position: "absolute",
              left: "50%",
              top: "42%",
              width: size,
              height: size,
              marginLeft: -size / 2,
              marginTop: -size / 2,
              borderRadius: "50%",
              border: `${3 - i * 0.6}px solid ${color}`,
              opacity: interpolate(t, [0, 4, 26], [0, 0.6, 0], clamp),
              scale: interpolate(t, [0, 26], [0.2, 1], { ...clamp, easing: Easing.bezier(0.16, 1, 0.3, 1) }),
            }}
          />
        );
      })}
    </>
  );
}

/** Flat geometric confetti (squares, circles, triangles) in the given colours. */
export function Confetti({ colors, seed, start = 0, count = 28 }: { colors: string[]; seed: string; start?: number; count?: number }) {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  return (
    <svg width={width} height={height} style={{ position: "absolute", inset: 0 }} aria-hidden>
      {Array.from({ length: count }, (_, i) => {
        const a = random(`${seed}-a-${i}`) * Math.PI * 2;
        const dist = 120 + random(`${seed}-d-${i}`) * width * 0.38;
        const t = interpolate(frame - start, [0, 30], [0, 1], { ...clamp, easing: Easing.bezier(0.16, 1, 0.3, 1) });
        const x = width / 2 + Math.cos(a) * dist * t;
        const y = height * 0.42 + Math.sin(a) * dist * t + (frame - start) * 0.9 * t;
        const s = 6 + random(`${seed}-s-${i}`) * 8;
        const color = colors[i % colors.length]!;
        const opacity = interpolate(frame - start, [0, 4, 50, 70], [0, 1, 0.9, 0], clamp);
        const rot = (frame - start) * (random(`${seed}-r-${i}`) * 8 - 4);
        const shape = i % 3;
        return (
          <g key={i} transform={`translate(${x} ${y}) rotate(${rot})`} opacity={opacity}>
            {shape === 0 && <rect x={-s / 2} y={-s / 2} width={s} height={s} rx={1.5} fill={color} />}
            {shape === 1 && <circle r={s / 2} fill={color} />}
            {shape === 2 && <path d={`M0 ${-s / 1.6}L${s / 1.8} ${s / 2.4}H${-s / 1.8}Z`} fill={color} />}
          </g>
        );
      })}
    </svg>
  );
}
