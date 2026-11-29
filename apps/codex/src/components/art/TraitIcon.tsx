"use client";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
import {
  TIER_INNER,
  getTrait,
  glyphPaths,
  tierFramePath,
  type TraitKey,
} from "@habit-fire/core";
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
 * Evolution emblem: the frame's shape grows with the tier (disc, diamond, hexagon, octagon,
 * star, rosette) around the trait or badge glyph. Flat colours, no glow.
 */
export function Emblem({
  glyph,
  tier,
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
  const { t: tx, localeTag } = useLocale();
  const base = locked ? "#2a303c" : color;
  const ticks = Array.from({ length: tier }, (_, i) => {
    const a = ((-90 + (360 / Math.max(tier, 1)) * i) * Math.PI) / 180;
    return [32 + 23.2 * Math.cos(a), 32 + 23.2 * Math.sin(a)] as const;
  });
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
      <path
        d={tierFramePath(tier)}
        fill={base}
        fillOpacity={locked ? 1 : 0.92}
      />
      <path
        d={tierFramePath(tier)}
        fill="none"
        stroke="#fff"
        strokeOpacity={0.16}
      />
      {!locked &&
        ticks.map(([x, y], i) => (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={1.3}
            fill="#0e1116"
            fillOpacity={0.5}
          />
        ))}
      <path d={TIER_INNER} fill="#11151c" />
      <g
        transform="translate(20 20)"
        fill="none"
        stroke={locked ? "#59606e" : color}
        strokeWidth={1.75}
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
