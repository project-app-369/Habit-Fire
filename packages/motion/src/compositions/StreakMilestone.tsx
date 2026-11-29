import { Easing, interpolate, useCurrentFrame } from "remotion";
import { art, DEFAULT_ART_BASE } from "../art";
import { Embers } from "../parts/Embers";
import { Glow, Rays, Shockwave } from "../parts/Burst";
import { Hero } from "../parts/Hero";
import { Stage } from "../parts/Stage";
import { Title } from "../parts/Title";
import { C } from "../theme";

export type StreakMilestoneProps = { days: number; artBase?: string; backdrop?: boolean };

/** A ring of pixel blocks fills around the companion flame, one per day (up to 30 shown). */
export function StreakMilestone({ days, artBase = DEFAULT_ART_BASE, backdrop }: StreakMilestoneProps) {
  return (
    <Stage backdrop={backdrop}>
      <Glow color={C.ember} intensity={0.4} />
      <Rays color={C.gold} start={20} />
      <Shockwave color={C.ember} start={22} />
      <Embers seed="streak" count={22} />
      <DayRing days={days} />
      <Hero src={art(artBase, "cinder")} size={190} top="40%" />
      <Title text={`${days}-DAY STREAK`} sub="The fire keeps growing." start={22} size={58} />
    </Stage>
  );
}

function DayRing({ days }: { days: number }) {
  const frame = useCurrentFrame();
  const n = Math.min(30, Math.max(3, days));
  const radius = 150;
  return (
    <div style={{ position: "absolute", left: "50%", top: "40%" }} aria-hidden>
      {Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2 - Math.PI / 2;
        const lit = interpolate(frame, [i * (18 / n), i * (18 / n) + 4], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              width: 14,
              height: 14,
              left: Math.cos(a) * radius - 7,
              top: Math.sin(a) * radius - 7,
              background: lit > 0.5 ? (i % 7 === 6 ? C.gold : C.ember) : C.slag,
              boxShadow: lit > 0.5 ? `0 0 12px ${C.ember}` : undefined,
              scale: interpolate(lit, [0, 0.6, 1], [0.4, 1.4, 1], { easing: Easing.out(Easing.quad) }),
            }}
          />
        );
      })}
    </div>
  );
}
