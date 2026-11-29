import { Easing, interpolate, useCurrentFrame } from "remotion";
import { Confetti, Rings } from "../parts/Burst";
import { Stage } from "../parts/Stage";
import { Title } from "../parts/Title";
import { C, DISPLAY_FONT } from "../theme";

export type LevelUpProps = {
  level: number;
  color?: string;
  backdrop?: boolean;
  heading?: string;
  caption?: string;
};

/** Personal level up: rings pulse out and the new level number lands in the middle. */
export function LevelUp({
  level,
  color = C.accent,
  backdrop,
  heading,
  caption,
}: LevelUpProps) {
  return (
    <Stage backdrop={backdrop} color={color}>
      <Rings color={color} start={4} />
      <Confetti colors={[color, C.coin, C.text]} seed="lvl" start={10} />
      <LevelNumber level={level} color={color} />
      <Title
        text={heading ?? "Level up"}
        sub={caption ?? `You reached personal level ${level}`}
        start={12}
      />
    </Stage>
  );
}

function LevelNumber({ level, color }: { level: number; color: string }) {
  const frame = useCurrentFrame();
  const size = 230;
  return (
    <div style={{ position: "absolute", left: "50%", top: "42%", width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2 }}>
      <svg width={size} height={size} viewBox="0 0 100 100" style={{ position: "absolute", inset: 0 }} aria-hidden>
        <circle cx="50" cy="50" r="44" fill={C.surface} stroke={C.line} strokeWidth="2" />
        <circle cx="50" cy="50" r="44" fill="none" stroke={color} strokeWidth="4" strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={interpolate(frame, [0, 22], [1, 0], { extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) })} transform="rotate(-90 50 50)" />
      </svg>
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: DISPLAY_FONT,
          fontWeight: 700,
          fontSize: 96,
          color: C.text,
          opacity: interpolate(frame, [12, 16], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
          scale: String(interpolate(frame, [12, 22], [1.8, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.34, 1.56, 0.64, 1) })),
        }}
      >
        {level}
      </div>
    </div>
  );
}
