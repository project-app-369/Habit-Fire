import { ease } from "../easing";
import { interpolate, useCurrentFrame } from "remotion";
import { Rings } from "../parts/Burst";
import { Stage } from "../parts/Stage";
import { Title } from "../parts/Title";
import { C } from "../theme";

export type ComebackProps = {
  daysAway: number;
  count: number;
  color?: string;
  backdrop?: boolean;
  heading?: string;
  caption?: string;
};

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/**
 * A row of active days, a dashed gap for the days away, then today's dot lands and the line
 * picks up again. Quieter than other milestones: one pulse, no confetti.
 */
export function Comeback({
  daysAway,
  count,
  color = C.accent,
  backdrop,
  heading,
  caption,
}: ComebackProps) {
  const sub =
    count > 1
      ? `Comeback number ${count}. Returning is the skill.`
      : "Returning is the skill.";
  return (
    <Stage backdrop={backdrop}>
      <Track daysAway={daysAway} color={color} />
      <Rings color={color} start={30} count={1} />
      <Title
        text={heading ?? "Welcome back"}
        sub={caption ?? sub}
        start={28}
        size={56}
      />
    </Stage>
  );
}

function Track({ daysAway, color }: { daysAway: number; color: string }) {
  const frame = useCurrentFrame();
  const before = 5;
  const gap = Math.max(2, Math.min(6, daysAway - 1));
  const after = 3;
  const total = before + gap + 1 + after;
  const width = 400;
  const step = width / (total - 1);
  const y = 0;
  const dots = Array.from({ length: total }, (_, i) => i);
  const reveal = interpolate(frame, [0, 36], [0, total], { ...clamp, easing: ease("inOut") });
  const todayIndex = before + gap;
  const land = interpolate(frame, [26, 32, 40], [0, 1.5, 1], clamp);
  return (
    <svg width={width + 40} height={80} viewBox={`-20 -40 ${width + 40} 80`} style={{ position: "absolute", left: "50%", top: "40%", marginLeft: -(width + 40) / 2, marginTop: -40 }} aria-hidden>
      <line x1={0} y1={y} x2={step * (before - 1)} y2={y} stroke={color} strokeWidth={4} strokeLinecap="round" opacity={interpolate(reveal, [0, before], [0, 1], clamp)} />
      <line
        x1={step * (before - 1)}
        y1={y}
        x2={step * todayIndex}
        y2={y}
        stroke={C.muted}
        strokeWidth={3}
        strokeLinecap="round"
        strokeDasharray="1 12"
        opacity={interpolate(reveal, [before, todayIndex], [0, 0.7], clamp)}
      />
      <line
        x1={step * todayIndex}
        y1={y}
        x2={step * (total - 1)}
        y2={y}
        stroke={color}
        strokeWidth={4}
        strokeLinecap="round"
        strokeDasharray={`${interpolate(frame, [40, 60], [0, step * after], clamp)} ${width}`}
        opacity={0.6}
      />
      {dots.map((i) => {
        if (i >= before && i < todayIndex) return null;
        const isToday = i === todayIndex;
        const future = i > todayIndex;
        const shown = isToday ? land : future ? interpolate(frame, [40 + (i - todayIndex) * 5, 46 + (i - todayIndex) * 5], [0, 1], clamp) : interpolate(reveal, [i, i + 1], [0, 1], clamp);
        return (
          <circle
            key={i}
            cx={step * i}
            cy={y}
            r={(isToday ? 13 : 8) * Math.max(0, shown)}
            fill={future ? C.surface : color}
            stroke={color}
            strokeWidth={future ? 2 : 0}
          />
        );
      })}
    </svg>
  );
}
