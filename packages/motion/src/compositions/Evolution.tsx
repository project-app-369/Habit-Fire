import { getTrait, tierDef } from "@habit-fire/core";
import { Confetti, Rings } from "../parts/Burst";
import { AnimatedEmblem } from "../parts/Emblem";
import { Stage } from "../parts/Stage";
import { Title } from "../parts/Title";
import { C } from "../theme";

export type EvolutionProps = {
  trait: string;
  tier: number;
  backdrop?: boolean;
  heading?: string;
  caption?: string;
};

/** A trait passed an evolution gate: the emblem frame morphs from the old tier shape to the new one. */
export function Evolution({ trait, tier, backdrop, heading, caption }: EvolutionProps) {
  const def = getTrait(trait);
  const color = def?.color ?? C.accent;
  return (
    <Stage backdrop={backdrop} color={color}>
      <Rings color={color} start={14} count={3} />
      <Confetti colors={[color, C.coin, C.text]} seed={`ev-${trait}`} start={18} count={32} />
      <AnimatedEmblem glyph={trait} color={color} tier={tier} fromTier={Math.max(0, tier - 1)} size={270} />
      <Title
        text={heading ?? `${def?.short ?? trait}: ${tierDef(tier).name}`}
        sub={caption ?? "Evolved. Consistency unlocked a new tier."}
        start={20}
        size={50}
      />
    </Stage>
  );
}
