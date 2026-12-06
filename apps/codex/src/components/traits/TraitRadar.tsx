"use client";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
import { TRAITS, radarPoints, type TraitDef } from "@habit-fire/core";
import { TraitIcon } from "../art/TraitIcon";
import type { CSSProperties } from "react";
/** Icons share the exact spoke angle; their centres sit outside the outer ring. */
export function TraitRadar({
  current,
  definitions = TRAITS,
  previous,
  size = 280,
  highlight,
  onSelect,
}: {
  current: number[];
  definitions?: readonly TraitDef[];
  previous?: number[];
  size?: number;
  highlight?: string | null;
  onSelect?: (key: string) => void;
}) {
  const { t: tx, localeTag } = useLocale();
  const pad = 50;
  const inner = size - pad * 2;
  const centre = size / 2;
  const radius = inner / 2;
  const points = (values: number[]) =>
    radarPoints(values, inner, 0).map(([x, y]) => [x + pad, y + pad] as const);
  const polygon = (values: number[]) =>
    points(values)
      .map((p) => p.join(","))
      .join(" ");
  const axis = points(definitions.map(() => 1));
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="trait-radar h-auto w-full max-w-[340px]"
      role={onSelect ? "group" : "img"}
      aria-label={tx("Trait profile radar")}
    >
      {[0.25, 0.5, 0.75, 1].map((r) => (
        <polygon
          key={r}
          points={polygon(definitions.map(() => r))}
          fill="none"
          stroke="currentColor"
          strokeOpacity={r === 1 ? 0.24 : 0.12}
        />
      ))}
      {axis.map(([x, y], i) => (
        <line
          key={i}
          x1={centre}
          y1={centre}
          x2={x}
          y2={y}
          stroke="currentColor"
          strokeOpacity={0.14}
        />
      ))}
      {previous && (
        <polygon
          points={polygon(previous)}
          fill="none"
          stroke="var(--radar-previous, currentColor)"
          strokeOpacity={0.85}
          strokeDasharray="4 4"
          strokeWidth={1.5}
        />
      )}
      <polygon
        points={polygon(current)}
        fill="var(--accent)"
        fillOpacity={0.2}
        stroke="var(--accent)"
        strokeWidth={2}
        strokeLinejoin="round"
        className="radar-shape"
      />
      {points(current).map(([x, y], i) => (
        <circle
          key={definitions[i]!.key}
          cx={x}
          cy={y}
          r={highlight === definitions[i]!.key ? 4 : 2.8}
          fill="var(--accent)"
        />
      ))}
      {axis.map(([x, y], i) => {
        const trait = definitions[i]!;
        const scale = (radius + 26) / radius;
        const lx = centre + (x - centre) * scale;
        const ly = centre + (y - centre) * scale;
        return (
          <g
            key={trait.key}
            data-trait-axis={trait.key}
            style={{ "--radar-trait": trait.color } as CSSProperties}
            transform={`translate(${lx} ${ly})`}
            role={onSelect ? "button" : undefined}
            tabIndex={onSelect ? 0 : undefined}
            aria-label={tx(trait.name)}
            aria-pressed={onSelect ? highlight === trait.key : undefined}
            onClick={() => onSelect?.(trait.key)}
            onKeyDown={(e) => {
              if (onSelect && (e.key === "Enter" || e.key === " ")) {
                e.preventDefault();
                onSelect(trait.key);
              }
            }}
            className={
              onSelect ? "radar-trait-button cursor-pointer" : undefined
            }
            opacity={highlight && highlight !== trait.key ? 0.5 : 1}
          >
            <title>{tx(trait.name)}</title>
            <circle r={22} fill="transparent" />
            <g transform="translate(-10 -10)">
              <TraitIcon trait={trait.key} size={20} />
            </g>
          </g>
        );
      })}
    </svg>
  );
}
