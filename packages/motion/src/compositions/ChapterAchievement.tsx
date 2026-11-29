import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

export type ChapterAchievementProps = { number: number; color: string };
export function ChapterAchievement({ number, color }: ChapterAchievementProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const entrance = spring({
    frame,
    fps,
    config: { damping: 22, stiffness: 95 },
  });
  const light = interpolate(frame, [0, 40, 100], [0, 0.35, 0.12], {
    extrapolateRight: "clamp",
  });
  return (
    <AbsoluteFill
      style={{
        alignItems: "center",
        justifyContent: "center",
        fontFamily: "system-ui",
        color: "#f5f5f5",
        opacity: entrance,
      }}
    >
      <div
        style={{
          position: "absolute",
          width: 420,
          height: 420,
          borderRadius: "50%",
          background: `radial-gradient(circle, ${color}, transparent 70%)`,
          opacity: light,
          transform: `scale(${0.5 + entrance * 0.6})`,
        }}
      />
      <div
        style={{
          transform: `translateY(${(1 - entrance) * 35}px)`,
          textAlign: "center",
          zIndex: 1,
        }}
      >
        <div
          style={{
            margin: "0 auto 28px",
            width: 112,
            height: 112,
            border: `2px solid ${color}`,
            borderRadius: 32,
            display: "grid",
            placeItems: "center",
            fontSize: 54,
            boxShadow: `0 0 48px ${color}35`,
          }}
        >
          ✦
        </div>
        <p
          style={{
            fontSize: 16,
            letterSpacing: 4,
            textTransform: "uppercase",
            color,
          }}
        >
          Chapter {number}
        </p>
        <h1 style={{ fontSize: 42, margin: "12px 0" }}>
          You followed through.
        </h1>
        <p style={{ fontSize: 18, color: "#a1a1aa" }}>
          Carry the evidence into your next chapter.
        </p>
      </div>
    </AbsoluteFill>
  );
}
