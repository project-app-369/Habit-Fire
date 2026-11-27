import type { FlameStage } from "@habit-fire/core";

const STAGE_SCALE: Record<FlameStage, number> = {
  cold_ash: 0.35,
  spark: 0.55,
  ember: 0.72,
  blaze: 0.88,
  inferno: 1,
};

/** Pixel-ish flame whose size follows today's stage and whose colours follow the equipped skin. */
export function Flame({
  stage,
  colors,
  size = 96,
}: {
  stage: FlameStage;
  colors: { core: string; glow: string };
  size?: number;
}) {
  const scale = STAGE_SCALE[stage];
  const isInferno = stage === "inferno";
  const core = isInferno && colors.core === "#ff6b2c" ? "#38bdf8" : colors.core;
  const glow = isInferno && colors.glow === "#ffb84d" ? "#a5f3fc" : colors.glow;
  const cold = stage === "cold_ash";

  return (
    <div className="relative flex items-end justify-center" style={{ width: size, height: size }} aria-label={`Flame: ${stage}`}>
      {!cold && (
        <div
          className="absolute inset-x-2 bottom-1 rounded-full blur-xl transition-all duration-700"
          style={{ height: size * scale * 0.6, background: glow, opacity: 0.35 }}
        />
      )}
      <svg
        viewBox="0 0 16 16"
        width={size * scale}
        height={size * scale}
        className={`relative transition-all duration-700 ${cold ? "" : "animate-flicker"}`}
        style={{ imageRendering: "pixelated" }}
        shapeRendering="crispEdges"
      >
        {cold ? (
          <g fill="#3f3f46">
            <rect x="4" y="12" width="8" height="2" />
            <rect x="6" y="10" width="4" height="2" />
            <rect x="7" y="9" width="1" height="1" fill="#71717a" />
          </g>
        ) : (
          <>
            <g fill={core}>
              <rect x="7" y="1" width="2" height="2" />
              <rect x="6" y="3" width="4" height="2" />
              <rect x="5" y="5" width="6" height="2" />
              <rect x="4" y="7" width="8" height="4" />
              <rect x="5" y="11" width="6" height="2" />
              <rect x="6" y="13" width="4" height="1" />
              <rect x="10" y="4" width="1" height="1" />
              <rect x="4" y="5" width="1" height="1" />
            </g>
            <g fill={glow}>
              <rect x="7" y="6" width="2" height="2" />
              <rect x="6" y="8" width="4" height="3" />
              <rect x="7" y="11" width="2" height="1" />
            </g>
            <g fill="#fff7ed" opacity="0.85">
              <rect x="7" y="9" width="2" height="2" />
            </g>
          </>
        )}
      </svg>
    </div>
  );
}
