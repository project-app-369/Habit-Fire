import { Easing, Img, interpolate, random, useCurrentFrame } from "remotion";
import { art, DEFAULT_ART_BASE } from "../art";
import { Embers } from "../parts/Embers";
import { Glow, Rays, Shockwave } from "../parts/Burst";
import { Hero } from "../parts/Hero";
import { Stage } from "../parts/Stage";
import { Title } from "../parts/Title";
import { C } from "../theme";

export type BossDefeatedProps = { bossKey: string; bossName: string; artBase?: string; backdrop?: boolean };

/** The week's boss shakes, flashes and crumbles into embers; a trophy rises in its place. */
export function BossDefeated({ bossKey, bossName, artBase = DEFAULT_ART_BASE, backdrop }: BossDefeatedProps) {
  return (
    <Stage backdrop={backdrop}>
      <Glow color={C.danger} intensity={0.3} />
      <Boss src={art(artBase, bossKey)} />
      <Shockwave color={C.ember} start={24} duration={24} />
      <Rays color={C.gold} start={30} />
      <Embers seed="boss" count={26} />
      <Hero src={art(artBase, "item_trophy")} size={170} start={30} top="40%" />
      <Title text="BOSS DEFEATED" sub={bossName} start={34} size={54} />
    </Stage>
  );
}

function Boss({ src }: { src: string }) {
  const frame = useCurrentFrame();
  // Hit shake for the first 22 frames, then it shrinks and burns away.
  const shake = frame < 22 ? (random(`shake-${frame}`) - 0.5) * 18 : 0;
  return (
    <Img
      src={src}
      alt=""
      style={{
        position: "absolute",
        left: "50%",
        top: "42%",
        width: 280,
        height: 280,
        marginLeft: -140,
        marginTop: -140,
        objectFit: "contain",
        translate: `${shake}px ${interpolate(frame, [22, 34], [0, 30], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}px`,
        scale: interpolate(frame, [22, 34], [1, 0.4], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.in(Easing.cubic) }),
        opacity: interpolate(frame, [26, 34], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
        // Every few frames the boss flashes white, as if struck.
        filter: frame < 22 && frame % 6 < 2 ? "brightness(3) saturate(0)" : "drop-shadow(0 18px 24px rgba(0,0,0,0.55))",
      }}
    />
  );
}
