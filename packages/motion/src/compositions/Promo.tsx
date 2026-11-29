import { AbsoluteFill, Img, interpolate, Sequence, useCurrentFrame, useVideoConfig } from "remotion";
import { art, DEFAULT_ART_BASE } from "../art";
import { BossDefeated } from "./BossDefeated";
import { ForgeLoop } from "./ForgeLoop";
import { LevelUp } from "./LevelUp";
import { PerfectDay } from "./PerfectDay";
import { C, BODY_FONT, DISPLAY_FONT } from "../theme";

export type PromoProps = { artBase?: string };

/** 12-second square promo: title card, a day of rituals, the payoffs, sign-off. Rendered from Studio. */
export function Promo({ artBase = DEFAULT_ART_BASE }: PromoProps) {
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 60%, #1d1410 0%, ${C.obsidian} 70%)` }}>
      <Sequence durationInFrames={3 * fps} name="Title">
        <ForgeLoop artBase={artBase} />
        <Caption text="Habit Fire" sub="Every completion feeds the flame." />
      </Sequence>
      <Sequence from={3 * fps} durationInFrames={3 * fps} name="Rituals">
        <Checklist artBase={artBase} />
      </Sequence>
      <Sequence from={6 * fps} durationInFrames={2 * fps} name="Level up">
        <LevelUp level={12} artBase={artBase} />
      </Sequence>
      <Sequence from={8 * fps} durationInFrames={2 * fps} name="Boss">
        <BossDefeated bossKey="burnout_hydra" bossName="The Burnout Hydra" artBase={artBase} />
      </Sequence>
      <Sequence from={10 * fps} durationInFrames={2 * fps} name="Perfect day">
        <PerfectDay done={6} artBase={artBase} />
      </Sequence>
    </AbsoluteFill>
  );
}

function Caption({ text, sub }: { text: string; sub: string }) {
  const frame = useCurrentFrame();
  return (
    <div style={{ position: "absolute", top: "14%", left: 0, right: 0, textAlign: "center", opacity: interpolate(frame, [0, 12], [0, 1], { extrapolateRight: "clamp" }) }}>
      <div style={{ fontFamily: DISPLAY_FONT, fontWeight: 700, fontSize: 110, color: C.text, textShadow: `0 0 30px ${C.ember}88, 6px 6px 0 #000` }}>{text}</div>
      <div style={{ fontFamily: BODY_FONT, fontSize: 38, color: C.muted, marginTop: 12 }}>{sub}</div>
    </div>
  );
}

const RITUALS = [
  { title: "Morning mobility", icon: "attr_vitality" },
  { title: "Deep work sprint", icon: "attr_focus" },
  { title: "Ship the MVP", icon: "attr_craft" },
  { title: "Read 15 pages", icon: "attr_mind" },
];

function Checklist({ artBase }: { artBase: string }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill style={{ padding: 120, justifyContent: "center", gap: 28 }}>
      <div style={{ fontFamily: DISPLAY_FONT, fontSize: 64, color: C.gold, marginBottom: 12 }}>Today</div>
      {RITUALS.map((r, i) => {
        const at = 8 + i * Math.round(0.45 * fps);
        const done = frame >= at + 6;
        return (
          <div
            key={r.title}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 28,
              padding: "26px 32px",
              borderRadius: 24,
              border: `2px solid ${done ? C.ember : C.slag}`,
              background: C.forge,
              boxShadow: done ? `0 0 36px -8px ${C.ember}` : undefined,
              opacity: interpolate(frame, [i * 3, i * 3 + 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
              translate: `${interpolate(frame, [i * 3, i * 3 + 10], [60, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}px 0`,
            }}
          >
            <div style={{ width: 44, height: 44, borderRadius: 10, border: `3px solid ${done ? C.ember : "#52525b"}`, background: done ? C.ember : C.obsidian, scale: interpolate(frame, [at + 6, at + 9, at + 12], [1, 1.25, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }} />
            <Img src={art(artBase, r.icon)} alt="" style={{ width: 64, height: 64 }} />
            <div style={{ fontFamily: BODY_FONT, fontSize: 44, fontWeight: 600, color: done ? C.muted : C.text, textDecoration: done ? "line-through" : undefined }}>{r.title}</div>
            <div style={{ marginLeft: "auto", fontFamily: DISPLAY_FONT, fontSize: 36, color: C.gold, opacity: interpolate(frame, [at + 6, at + 10], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }}>+12 XP</div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
}
