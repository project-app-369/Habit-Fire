import { ease } from "../easing";
import { interpolate, useCurrentFrame } from "remotion";
import { TIER_INNER, glyphPaths, tierFramePath } from "@habit-fire/core";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/**
 * Animated emblem from the shared art: the frame pops in, and with `fromTier` the old frame
 * shape cross-fades into the new one (an evolution). The glyph draws itself in.
 */
export function AnimatedEmblem({
  glyph,
  color,
  tier,
  fromTier,
  size = 260,
  start = 0,
  top = "42%",
}: {
  glyph: string;
  color: string;
  tier: number;
  fromTier?: number;
  size?: number;
  start?: number;
  top?: string;
}) {
  const frame = useCurrentFrame() - start;
  const pop = interpolate(frame, [0, 14], [0.4, 1], { ...clamp, easing: ease("spring") });
  const morph = fromTier == null ? 1 : interpolate(frame, [14, 30], [0, 1], clamp);
  const draw = interpolate(frame, [6, 26], [1, 0], clamp);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      style={{ position: "absolute", left: "50%", top, marginLeft: -size / 2, marginTop: -size / 2, scale: String(pop), opacity: interpolate(frame, [0, 5], [0, 1], clamp) }}
      aria-hidden
    >
      {fromTier != null && <path d={tierFramePath(fromTier)} fill={color} fillOpacity={0.9 * (1 - morph)} />}
      <path d={tierFramePath(tier)} fill={color} fillOpacity={0.92 * morph} style={{ transformOrigin: "32px 32px", scale: String(0.85 + 0.15 * morph) }} />
      <path d={tierFramePath(tier)} fill="none" stroke="#fff" strokeOpacity={0.18 * morph} />
      <path d={TIER_INNER} fill="#11151c" />
      <g transform="translate(20 20)" fill="none" stroke={color} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
        {glyphPaths(glyph).map((d) => (
          <path key={d} d={d} pathLength={1} strokeDasharray={1} strokeDashoffset={draw} />
        ))}
      </g>
    </svg>
  );
}
