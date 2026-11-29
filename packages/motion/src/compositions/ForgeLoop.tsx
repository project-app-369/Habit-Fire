import { AbsoluteFill, Img, useCurrentFrame, useVideoConfig } from "remotion";
import { art, DEFAULT_ART_BASE } from "../art";
import { Embers } from "../parts/Embers";
import { C } from "../theme";

export type ForgeLoopProps = { artBase?: string };

const PARTY = [
  { key: "forgewright", size: 92, x: -150 },
  { key: "ember_ranger", size: 104, x: -78 },
  { key: "ironheart", size: 104, x: 78 },
  { key: "ash_sage", size: 92, x: 150 },
] as const;

/**
 * Seamless loop for the sign-in screen: the party gathers around Cinder while the fire breathes
 * and embers rise. Everything is a whole number of sine cycles over the clip, so it loops cleanly.
 */
export function ForgeLoop({ artBase = DEFAULT_ART_BASE }: ForgeLoopProps) {
  const frame = useCurrentFrame();
  const { durationInFrames, width, height } = useVideoConfig();
  const phase = (frame / durationInFrames) * Math.PI * 2;
  const breathe = (Math.sin(phase * 2) + 1) / 2;
  const ground = height * 0.86;
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <div
        aria-hidden
        style={{
          position: "absolute",
          left: "50%",
          top: ground - 70,
          width: 360,
          height: 140,
          marginLeft: -180,
          borderRadius: "50%",
          background: `radial-gradient(closest-side, ${C.ember}${Math.round(60 + breathe * 50).toString(16)}, transparent)`,
          filter: "blur(6px)",
        }}
      />
      <Embers seed="forge" count={16} loop />
      {PARTY.map((p, i) => (
        <Img
          key={p.key}
          src={art(artBase, p.key)}
          alt=""
          style={{
            position: "absolute",
            left: width / 2 + p.x - p.size / 2,
            top: ground - p.size,
            width: p.size,
            height: p.size,
            objectFit: "contain",
            translate: `0 ${Math.sin(phase * 2 + i * 1.3) * 3}px`,
            filter: "drop-shadow(0 10px 10px rgba(0,0,0,0.5))",
          }}
        />
      ))}
      <Img
        src={art(artBase, "cinder")}
        alt=""
        style={{
          position: "absolute",
          left: width / 2 - 70,
          top: ground - 150,
          width: 140,
          height: 140,
          objectFit: "contain",
          translate: `0 ${Math.sin(phase * 2) * -6}px`,
          scale: 1 + breathe * 0.04,
          filter: `drop-shadow(0 0 ${14 + breathe * 14}px rgba(255,107,44,0.6))`,
        }}
      />
    </AbsoluteFill>
  );
}
