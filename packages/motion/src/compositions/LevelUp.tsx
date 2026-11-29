import { Easing, interpolate, useCurrentFrame } from "remotion";
import { art, DEFAULT_ART_BASE } from "../art";
import { Embers } from "../parts/Embers";
import { Glow, Rays, Shockwave } from "../parts/Burst";
import { Hero } from "../parts/Hero";
import { Stage } from "../parts/Stage";
import { Title } from "../parts/Title";
import { C, DISPLAY_FONT } from "../theme";

export type LevelUpProps = { level: number; artBase?: string; backdrop?: boolean };

/** XP crystal bursts, the new level number slams in. */
export function LevelUp({ level, artBase = DEFAULT_ART_BASE, backdrop }: LevelUpProps) {
  return (
    <Stage backdrop={backdrop}>
      <Glow color={C.inferno} intensity={0.35} />
      <Rays color={C.inferno} start={4} />
      <Shockwave color={C.inferno} start={6} />
      <Shockwave color={C.gold} start={14} duration={26} />
      <Embers seed="lvl" color={C.inferno} count={22} />
      <Hero src={art(artBase, "item_xp_crystal")} size={220} start={0} top="38%" />
      <LevelNumber level={level} />
      <Title text="LEVEL UP" sub={`You reached level ${level}`} start={10} color={C.inferno} />
    </Stage>
  );
}

function LevelNumber({ level }: { level: number }) {
  const frame = useCurrentFrame();
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: "44%",
        textAlign: "center",
        fontFamily: DISPLAY_FONT,
        fontWeight: 700,
        fontSize: 120,
        color: C.text,
        textShadow: `0 0 30px ${C.inferno}, 6px 6px 0 #000`,
        opacity: interpolate(frame, [14, 18], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
        scale: interpolate(frame, [14, 24], [2.4, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.34, 1.56, 0.64, 1) }),
      }}
    >
      {level}
    </div>
  );
}
