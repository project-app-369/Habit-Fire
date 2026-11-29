"use client";

import { TRAITS, radarPoints, traitName } from "@habit-fire/core";
import { useT } from "@/lib/i18n";
import { TraitIcon } from "../art/TraitIcon";

/**
 * Trait profile radar. `current` and `previous` are 0..1 per trait (in TRAITS order):
 * the filled shape is now, the dashed outline is the earlier period, so growth and fade
 * read at a glance.
 */
export function TraitRadar({
  current,
  previous,
  size = 260,
  highlight,
  onSelect,
}: {
  current: number[];
  previous?: number[];
  size?: number;
  highlight?: string | null;
  onSelect?: (key: string) => void;
}) {
  const m = useT();
  const pad = 30;
  const inner = size - pad * 2;
  const shift = (pts: [number, number][]) => pts.map(([x, y]) => `${x + pad},${y + pad}`).join(" ");
  const rings = [0.25, 0.5, 0.75, 1];
  const axis = radarPoints(TRAITS.map(() => 1), inner, 0);
  const labels = radarPoints(TRAITS.map(() => 1.2), inner, 0);
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="h-auto w-full max-w-[320px]"
      role="img"
      aria-label={m.traitsPage.profileLabel}
    >
      {rings.map((r) => (
        <polygon key={r} points={shift(radarPoints(TRAITS.map(() => r), inner, 0))} fill="none" stroke="#fff" strokeOpacity={r === 1 ? 0.12 : 0.06} />
      ))}
      {axis.map(([x, y], i) => (
        <line key={i} x1={size / 2} y1={size / 2} x2={x + pad} y2={y + pad} stroke="#fff" strokeOpacity={0.06} />
      ))}
      {previous && <polygon points={shift(radarPoints(previous, inner, 0))} fill="none" stroke="#a1a1aa" strokeOpacity={0.7} strokeDasharray="3 4" strokeWidth={1.25} />}
      <polygon points={shift(radarPoints(current, inner, 0))} fill="var(--accent)" fillOpacity={0.16} stroke="var(--accent)" strokeWidth={1.75} strokeLinejoin="round" className="radar-shape" />
      {radarPoints(current, inner, 0).map(([x, y], i) => (
        <circle key={TRAITS[i]!.key} cx={x + pad} cy={y + pad} r={highlight === TRAITS[i]!.key ? 4.5 : 3} fill={TRAITS[i]!.color} />
      ))}
      {labels.map(([x, y], i) => {
        const t = TRAITS[i]!;
        return (
          <g
            key={t.key}
            transform={`translate(${x + pad - 9} ${y + pad - 9})`}
            onClick={onSelect ? () => onSelect(t.key) : undefined}
            className={onSelect ? "cursor-pointer" : undefined}
            opacity={highlight && highlight !== t.key ? 0.5 : 1}
          >
            <title>{traitName(m, t.key)}</title>
            <rect width={18} height={18} fill="transparent" />
            <TraitIcon trait={t.key} size={18} />
          </g>
        );
      })}
    </svg>
  );
}
