"use client";

import { TRAITS, radarPoints, traitName } from "@habit-fire/core";
import { useT } from "@/lib/i18n";
import { TraitIcon } from "../art/TraitIcon";
import { traitColor } from "@/lib/palette";

/** One shape on the radar. Values are 0..1 per trait, in TRAITS order. */
export interface RadarSeries {
  key: string;
  values: number[];
  /** The main shape is filled in the accent colour with a dot per trait; the rest are outlines. */
  main?: boolean;
  color?: string;
  dash?: string;
  opacity?: number;
}

/** Outline styles for comparison shapes, newest first, so each earlier month reads as further back. */
export const COMPARE_STYLES = [
  { color: "var(--color-zinc-300)", dash: "4 4", opacity: 0.85 },
  { color: "var(--color-zinc-400)", dash: "1.5 3.5", opacity: 0.7 },
  { color: "var(--color-zinc-500)", dash: "7 3 1.5 3", opacity: 0.65 },
] as const;

/**
 * Trait profile radar. The filled shape is the period in focus, the outlines are earlier
 * periods, so growth and fade read at a glance. `current`/`previous` stay as a shorthand for
 * one filled shape plus one dashed outline.
 */
export function TraitRadar({
  series,
  current,
  previous,
  size = 300,
  highlight,
  onSelect,
}: {
  series?: RadarSeries[];
  current?: number[];
  previous?: number[];
  size?: number;
  highlight?: string | null;
  onSelect?: (key: string) => void;
}) {
  const m = useT();
  const shapes: RadarSeries[] =
    series ??
    [
      ...(previous ? [{ key: "previous", values: previous, ...COMPARE_STYLES[1] }] : []),
      ...(current ? [{ key: "current", values: current, main: true }] : []),
    ];
  const main = shapes.find((s) => s.main);
  const pad = 32;
  const inner = size - pad * 2;
  const shift = (pts: [number, number][]) => pts.map(([x, y]) => `${x + pad},${y + pad}`).join(" ");
  const rings = [0.25, 0.5, 0.75, 1];
  const axis = radarPoints(TRAITS.map(() => 1), inner, 0);
  const labels = radarPoints(TRAITS.map(() => 1.2), inner, 0);
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="h-auto w-full max-w-[360px]" role="img" aria-label={m.traitsPage.profileLabel}>
      {rings.map((r) => (
        <polygon key={r} points={shift(radarPoints(TRAITS.map(() => r), inner, 0))} fill="none" style={{ stroke: "rgb(var(--ink))" }} strokeOpacity={r === 1 ? 0.14 : 0.07} />
      ))}
      {axis.map(([x, y], i) => (
        <line key={i} x1={size / 2} y1={size / 2} x2={x + pad} y2={y + pad} style={{ stroke: "rgb(var(--ink))" }} strokeOpacity={0.07} />
      ))}
      {shapes
        .filter((s) => !s.main)
        .map((s) => (
          <polygon
            key={s.key}
            points={shift(radarPoints(s.values, inner, 0))}
            fill="none"
            style={{ stroke: s.color ?? "var(--color-zinc-400)" }}
            strokeOpacity={s.opacity ?? 0.7}
            strokeDasharray={s.dash ?? "3 4"}
            strokeWidth={1.4}
            strokeLinejoin="round"
            className="radar-shape"
          />
        ))}
      {main && (
        <>
          <polygon
            points={shift(radarPoints(main.values, inner, 0))}
            fill="var(--accent)"
            fillOpacity={0.16}
            stroke="var(--accent)"
            strokeWidth={1.9}
            strokeLinejoin="round"
            className="radar-shape"
          />
          {radarPoints(main.values, inner, 0).map(([x, y], i) => (
            <circle key={TRAITS[i]!.key} cx={x + pad} cy={y + pad} r={highlight === TRAITS[i]!.key ? 4.5 : 3} style={{ fill: traitColor(TRAITS[i]!.key) }} className="radar-shape" />
          ))}
        </>
      )}
      {labels.map(([x, y], i) => {
        const t = TRAITS[i]!;
        return (
          <g
            key={t.key}
            transform={`translate(${x + pad - 10} ${y + pad - 10})`}
            onClick={onSelect ? () => onSelect(t.key) : undefined}
            className={onSelect ? "cursor-pointer" : undefined}
            opacity={highlight && highlight !== t.key ? 0.5 : 1}
          >
            <title>{traitName(m, t.key)}</title>
            <rect width={20} height={20} fill="transparent" />
            <TraitIcon trait={t.key} size={20} />
          </g>
        );
      })}
    </svg>
  );
}
