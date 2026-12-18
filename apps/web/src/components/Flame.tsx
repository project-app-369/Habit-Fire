import type { FlameStage } from "@habit-fire/core";
import { GameArt, flameStageKey } from "./GameArt";

/** Skinned flames come as one model, so their size follows the stage here (the stage models already grow on their own). */
const STAGE_SCALE: Record<FlameStage, number> = {
  cold_ash: 0.5,
  spark: 0.55,
  ember: 0.72,
  blaze: 0.88,
  inferno: 1,
};

/** Low-poly 3D flame: today's stage, in the equipped skin's colours. */
export function Flame({
  stage,
  skin,
  size = 96,
}: {
  stage: FlameStage;
  /** Shop flame skin key; the default ember skin uses the stage models (spark → inferno). */
  skin?: string;
  size?: number;
}) {
  const cold = stage === "cold_ash";
  const skinned = Boolean(skin && skin !== "classic_ember" && !cold);
  const glow = stage === "inferno" ? "#38bdf8" : "#ff6b2c";

  return (
    <div className="relative flex items-end justify-center" style={{ width: size, height: size }} aria-label={`Flame: ${stage.replace("_", " ")}`} role="img">
      {!cold && (
        <div
          className="absolute inset-x-3 bottom-1 rounded-full blur-xl transition-all duration-700"
          style={{ height: size * STAGE_SCALE[stage] * 0.5, background: glow, opacity: 0.28 }}
        />
      )}
      {skinned ? (
        <GameArt name={`flame_skin_${skin}`} size={Math.round(size * STAGE_SCALE[stage])} className="relative transition-all duration-700" priority />
      ) : (
        <GameArt name={flameStageKey(stage)} size={size} className="relative" priority />
      )}
    </div>
  );
}
