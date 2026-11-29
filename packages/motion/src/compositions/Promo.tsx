import { AbsoluteFill, interpolate, Sequence, useCurrentFrame, useVideoConfig } from "remotion";
import { TRAITS, radarPoints } from "@habit-fire/core";
import { Evolution } from "./Evolution";
import { LevelUp } from "./LevelUp";
import { PerfectDay } from "./PerfectDay";
import { C, BODY_FONT, DISPLAY_FONT } from "../theme";

export type PromoProps = Record<string, never>;

/** 12-second square promo: title, a trait profile growing, the payoffs. Rendered from Studio. */
export function Promo() {
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <Sequence durationInFrames={4 * fps} name="Profile">
        <GrowingRadar />
        <Caption text="Habit Fire" sub="Habits that build who you are." />
      </Sequence>
      <Sequence from={4 * fps} durationInFrames={3 * fps} name="Evolution">
        <Evolution trait="focus" tier={2} backdrop />
      </Sequence>
      <Sequence from={7 * fps} durationInFrames={2.5 * fps} name="Level up">
        <LevelUp level={12} backdrop />
      </Sequence>
      <Sequence from={9.5 * fps} durationInFrames={2.5 * fps} name="Complete day">
        <PerfectDay done={6} colors={TRAITS.slice(0, 4).map((t) => t.color)} backdrop />
      </Sequence>
    </AbsoluteFill>
  );
}

function GrowingRadar() {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const size = width * 0.62;
  const t = interpolate(frame, [10, 90], [0.15, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const values = [0.8, 0.5, 0.65, 0.7, 0.9, 0.55, 0.4, 0.6].map((v) => v * t);
  const pts = radarPoints(values, size, 0.1).map((p) => p.join(",")).join(" ");
  return (
    <svg width={size} height={size} style={{ position: "absolute", left: (width - size) / 2, top: width * 0.33 }} aria-hidden>
      {[0.33, 0.66, 1].map((r) => (
        <polygon key={r} points={radarPoints(TRAITS.map(() => r), size, 0.1).map((p) => p.join(",")).join(" ")} fill="none" stroke="#fff" strokeOpacity={0.08} />
      ))}
      <polygon points={pts} fill={C.accent} fillOpacity={0.18} stroke={C.accent} strokeWidth={3} />
      {radarPoints(values, size, 0.1).map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={7} fill={TRAITS[i]!.color} />
      ))}
    </svg>
  );
}

function Caption({ text, sub }: { text: string; sub: string }) {
  const frame = useCurrentFrame();
  return (
    <div style={{ position: "absolute", top: "8%", left: 0, right: 0, textAlign: "center", opacity: interpolate(frame, [0, 12], [0, 1], { extrapolateRight: "clamp" }) }}>
      <div style={{ fontFamily: DISPLAY_FONT, fontWeight: 700, fontSize: 96, color: C.text }}>{text}</div>
      <div style={{ fontFamily: BODY_FONT, fontSize: 38, color: C.muted, marginTop: 8 }}>{sub}</div>
    </div>
  );
}
