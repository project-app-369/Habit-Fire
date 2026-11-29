"use client";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
import { getTrait, glyphPaths, type TraitKey } from "@habit-fire/core";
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
  const { t: tx, localeTag } = useLocale();
  const stroke = color ?? getTrait(trait)?.color ?? "currentColor";
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={stroke}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
      role={title ? "img" : undefined}
      aria-label={title ? tx(title) : undefined}
      aria-hidden={title ? undefined : true}
    >
      {glyphPaths(trait).map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
/**
 * Trait or badge emblem: one simple style everywhere, a softly tinted circle with the line
 * glyph in the trait colour. The tier no longer changes the outline shape; it is shown in text.
 */
export function Emblem({
  glyph,
  tier: _tier,
  color,
  size = 48,
  locked = false,
  className = "",
  style,
  title,
}: {
  glyph: string;
  tier: number;
  color: string;
  size?: number;
  locked?: boolean;
  className?: string;
  style?: CSSProperties;
  title?: string;
}) {
  const { t: tx } = useLocale();
  const tone = locked ? "#59606e" : color;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={`shrink-0 ${className}`}
      style={style}
      role={title ? "img" : undefined}
      aria-label={title ? tx(title) : undefined}
      aria-hidden={title ? undefined : true}
    >
      <circle cx={32} cy={32} r={30} fill={tone} fillOpacity={locked ? 0.12 : 0.16} />
      <g
        transform="translate(20 20)"
        fill="none"
        stroke={tone}
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {glyphPaths(glyph).map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
    </svg>
  );
}
export function TraitEmblem({
  trait,
  tier,
  size = 48,
  locked,
  className,
}: {
  trait: TraitKey | string;
  tier: number;
  size?: number;
  locked?: boolean;
  className?: string;
}) {
  const { t: tx, localeTag } = useLocale();
  const def = getTrait(trait);
  return (
    <Emblem
      glyph={trait}
      tier={tier}
      color={def?.color ?? "#8b93ff"}
      size={size}
      locked={locked}
      className={className}
      title={def?.name}
    />
  );
}
/** Neutral colours for non-trait badges, by rank. */
export const RANK_COLORS = [
  "#94a3b8",
  "#7dd3fc",
  "#c4b5fd",
  "#f2c75c",
] as const;
