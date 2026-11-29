import { getTrait } from "@habit-fire/core";
import { Confetti, Rings } from "../parts/Burst";
import { AnimatedEmblem } from "../parts/Emblem";
import { Stage } from "../parts/Stage";
import { Title } from "../parts/Title";
import { C } from "../theme";

export type TraitLevelUpProps = {
  trait: string;
  level: number;
  tier: number;
  backdrop?: boolean;
  heading?: string;
  caption?: string;
};

/** A trait reached a new level: its emblem pops in and its colour pulses out. */
export function TraitLevelUp({ trait, level, tier, backdrop, heading, caption }: TraitLevelUpProps) {
  const def = getTrait(trait);
  const color = def?.color ?? C.accent;
  return (
    <Stage backdrop={backdrop} color={color}>
      <Rings color={color} start={4} count={2} />
      <Confetti colors={[color, C.text]} seed={`tl-${trait}`} start={8} count={18} />
      <AnimatedEmblem glyph={trait} color={color} tier={tier} size={240} />
      <Title text={heading ?? `${def?.short ?? trait} level ${level}`} sub={caption ?? def?.description} start={12} size={52} />
    </Stage>
  );
}
