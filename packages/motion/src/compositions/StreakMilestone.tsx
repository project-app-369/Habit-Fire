import { Easing, interpolate, useCurrentFrame } from "remotion";
import { Confetti, Rings } from "../parts/Burst";
import { Stage } from "../parts/Stage";
import { Title } from "../parts/Title";
import { C, DISPLAY_FONT } from "../theme";

export type StreakMilestoneProps = {
  days: number;
  color?: string;
  backdrop?: boolean;
  heading?: string;
  caption?: string;
};

/** A calendar grid fills in day by day (up to 35 shown), then the streak length lands on top. */
export function StreakMilestone({ days, color = C.accent, backdrop, heading, caption }: StreakMilestoneProps) {
  return (
    <Stage backdrop={backdrop} color={color}>
      <DayGrid days={days} color={color} />
      <Rings color={color} start={22} count={2} />
      <Confetti colors={[color, C.coin]} seed="streak" start={24} count={20} />
      <Title text={heading ?? `${days}-day streak`} sub={caption ?? "Showing up is the whole trick."} start={22} />
    </Stage>
  );
}

function DayGrid({ days, color }: { days: number; color: string }) {
  const frame = useCurrentFrame();
  const n = Math.min(35, Math.max(3, days));
  const cell = 30;
  const gap = 8;
  const cols = 7;
  const rows = Math.ceil(n / cols);
  const w = cols * cell + (cols - 1) * gap;
  const h = rows * cell + (rows - 1) * gap;
  return (
    <div style={{ position: "absolute", left: "50%", top: "40%", width: w, height: h, marginLeft: -w / 2, marginTop: -h / 2 }} aria-hidden>
      {Array.from({ length: n }, (_, i) => {
        const lit = interpolate(frame, [i * (18 / n), i * (18 / n) + 4], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: (i % cols) * (cell + gap),
              top: Math.floor(i / cols) * (cell + gap),
              width: cell,
              height: cell,
              borderRadius: 7,
              background: lit > 0.5 ? color : C.line,
              opacity: lit > 0.5 ? 0.35 + 0.65 * ((i + 1) / n) : 1,
              scale: String(interpolate(lit, [0, 0.6, 1], [0.5, 1.15, 1], { easing: Easing.out(Easing.quad) })),
            }}
          />
        );
      })}
      <div
        style={{
          position: "absolute",
          inset: -20,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: DISPLAY_FONT,
          fontWeight: 700,
          fontSize: 110,
          color: C.text,
          opacity: interpolate(frame, [20, 26], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
          scale: String(
            interpolate(frame, [20, 30], [1.6, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.34, 1.56, 0.64, 1) }),
          ),
        }}
      >
        {days}
      </div>
    </div>
  );
}
