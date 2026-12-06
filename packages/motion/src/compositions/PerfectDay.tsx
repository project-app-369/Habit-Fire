import { ease } from "../easing";
import { interpolate, useCurrentFrame } from "remotion";
import { Confetti, Rings } from "../parts/Burst";
import { Stage } from "../parts/Stage";
import { Title } from "../parts/Title";
import { C } from "../theme";

export type PerfectDayProps = {
  done: number;
  colors?: string[];
  backdrop?: boolean;
  heading?: string;
  caption?: string;
};

/** Every planned item done: a ring of check segments closes, one per item. */
export function PerfectDay({
  done,
  colors = [C.accent],
  backdrop,
  heading,
  caption,
}: PerfectDayProps) {
  const color = colors[0] ?? C.accent;
  return (
    <Stage backdrop={backdrop} color={color}>
      <Segments done={done} colors={colors} />
      <Check color={color} />
      <Rings color={color} start={24} />
      <Confetti colors={[...colors, C.text]} seed="perfect" start={26} />
      <Title
        text={heading ?? "Complete day"}
        sub={caption ?? `All ${done} done.`}
        start={26}
      />
    </Stage>
  );
}

function Segments({ done, colors }: { done: number; colors: string[] }) {
  const frame = useCurrentFrame();
  const n = Math.max(3, Math.min(16, done));
  const r = 40;
  const gap = 0.06;
  return (
    <svg width={300} height={300} viewBox="0 0 100 100" style={{ position: "absolute", left: "50%", top: "42%", marginLeft: -150, marginTop: -150 }} aria-hidden>
      {Array.from({ length: n }, (_, i) => {
        const a0 = (i / n) * Math.PI * 2 - Math.PI / 2 + gap;
        const a1 = ((i + 1) / n) * Math.PI * 2 - Math.PI / 2 - gap;
        const on = interpolate(frame, [i * (20 / n), i * (20 / n) + 4], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        const d = `M${50 + Math.cos(a0) * r} ${50 + Math.sin(a0) * r}A${r} ${r} 0 0 1 ${50 + Math.cos(a1) * r} ${50 + Math.sin(a1) * r}`;
        return <path key={i} d={d} fill="none" strokeWidth={6} strokeLinecap="round" stroke={on > 0.5 ? colors[i % colors.length] : C.line} />;
      })}
    </svg>
  );
}

function Check({ color }: { color: string }) {
  const frame = useCurrentFrame();
  return (
    <svg width={140} height={140} viewBox="0 0 24 24" style={{ position: "absolute", left: "50%", top: "42%", marginLeft: -70, marginTop: -70 }} aria-hidden>
      <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke={color} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={interpolate(frame, [20, 32], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease("out") })} />
    </svg>
  );
}
