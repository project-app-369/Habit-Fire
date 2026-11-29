import { Img, interpolate, useCurrentFrame } from "remotion";
import { art, DEFAULT_ART_BASE } from "../art";
import { Embers } from "../parts/Embers";
import { Glow, Rays, Shockwave } from "../parts/Burst";
import { Stage } from "../parts/Stage";
import { Title } from "../parts/Title";
import { C } from "../theme";

export type PerfectDayProps = { done: number; artBase?: string; backdrop?: boolean };

const STAGES = ["flame_spark", "flame_ember", "flame_blaze", "flame_inferno"] as const;

/** The day's flame climbs through every stage to a blue inferno. */
export function PerfectDay({ done, artBase = DEFAULT_ART_BASE, backdrop }: PerfectDayProps) {
  return (
    <Stage backdrop={backdrop}>
      <Glow color={C.inferno} intensity={0.3} />
      <Rays color={C.inferno} start={26} rays={16} />
      <Shockwave color={C.inferno} start={26} />
      <Embers seed="perfect" color={C.inferno} count={24} />
      {STAGES.map((key, i) => (
        <FlameStep key={key} src={art(artBase, key)} index={i} last={i === STAGES.length - 1} />
      ))}
      <Title text="PERFECT DAY" sub={`All ${done} done. The flame burns blue.`} start={28} color={C.inferno} size={58} />
    </Stage>
  );
}

function FlameStep({ src, index, last }: { src: string; index: number; last: boolean }) {
  const frame = useCurrentFrame();
  const at = index * 8;
  const size = 150 + index * 30;
  return (
    <Img
      src={src}
      alt=""
      style={{
        position: "absolute",
        left: "50%",
        top: "40%",
        width: size,
        height: size,
        marginLeft: -size / 2,
        marginTop: -size / 2,
        objectFit: "contain",
        opacity: last
          ? interpolate(frame, [at, at + 6], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
          : interpolate(frame, [at, at + 4, at + 8, at + 12], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
        scale: interpolate(frame, [at, at + 8], [0.6, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
        translate: last ? `0 ${Math.sin(frame / 8) * 5}px` : undefined,
        filter: "drop-shadow(0 0 30px rgba(56,189,248,0.45))",
      }}
    />
  );
}
