import { getTrait, glyphPaths, type TraitKey } from "@habit-fire/core";
import { traitColor } from "@/lib/palette";
import type { CSSProperties } from "react";

/** Line icon for a trait (or a badge glyph), drawn from the shared art in packages/core/src/art.ts. */
export function TraitIcon({
  trait,
  size = 18,
  color,
  className = "",
  strokeWidth = 1.75,
  title,
}: {
  trait: string;
  size?: number;
  /** Defaults to the trait's own colour; pass "currentColor" to inherit. */
  color?: string;
  className?: string;
  strokeWidth?: number;
  title?: string;
}) {
  const stroke = color ?? (getTrait(trait) ? traitColor(trait) : "currentColor");
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      style={{ stroke }}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {glyphPaths(trait).map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

/**
 * Trait or badge emblem: one plain tinted disc with the line glyph inside, the same shape for
 * every tier so icons read as one clean set. The tier is shown in text next to it.
 */
export function Emblem({
  glyph,
  color,
  size = 48,
  locked = false,
  className = "",
  style,
  title,
}: {
  glyph: string;
  /** Kept for callers; the shape no longer changes with the tier. */
  tier?: number;
  color: string;
  size?: number;
  locked?: boolean;
  className?: string;
  style?: CSSProperties;
  title?: string;
}) {
  const ink = locked ? "var(--color-zinc-500)" : color;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={`shrink-0 ${className}`} style={style} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <circle cx={32} cy={32} r={30} style={{ fill: locked ? "var(--heat-0)" : color }} fillOpacity={locked ? 1 : 0.14} />
      <g transform="translate(18 18) scale(1.1667)" fill="none" style={{ stroke: ink }} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
        {glyphPaths(glyph).map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
    </svg>
  );
}

export function TraitEmblem({ trait, tier, size = 48, locked, className }: { trait: TraitKey | string; tier: number; size?: number; locked?: boolean; className?: string }) {
  const def = getTrait(trait);
  return <Emblem glyph={trait} tier={tier} color={traitColor(def?.key)} size={size} locked={locked} className={className} title={def?.name} />;
}

/** Neutral colours for non-trait badges, by rank. */
export const RANK_COLORS = ["var(--rank-0)", "var(--rank-1)", "var(--rank-2)", "var(--rank-3)"] as const;
