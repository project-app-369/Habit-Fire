"use client";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
import { getTrait, radarPoints, TRAIT_KEYS } from "@habit-fire/core";
/**
 * Quiet SVG decoration for hero cards: concentric orbit rings with one dot per trait,
 * coloured by the traits the user is building. Purely ornamental.
 */
export function OrbitDecoration({
  weights,
  className = "",
}: {
  weights: Partial<Record<string, number>>;
  className?: string;
}) {
  const { t: tx, localeTag } = useLocale();
  const max = Math.max(1, ...Object.values(weights).map((v) => v ?? 0));
  return (
    <svg
      viewBox="0 0 200 200"
      className={`pointer-events-none ${className}`}
      aria-hidden
    >
      {[92, 70, 48].map((r, i) => (
        <circle
          key={r}
          cx={100}
          cy={100}
          r={r}
          fill="none"
          stroke="#fff"
          strokeOpacity={0.05 + i * 0.015}
          strokeDasharray={i === 1 ? "2 6" : undefined}
        />
      ))}
      {TRAIT_KEYS.map((k, i) => {
        const w = (weights[k] ?? 0) / max;
        const a = -Math.PI / 2 + (2 * Math.PI * i) / TRAIT_KEYS.length;
        const r = 48 + (1 - w) * 44;
        return (
          <circle
            key={k}
            cx={100 + Math.cos(a) * r}
            cy={100 + Math.sin(a) * r}
            r={2 + w * 3.5}
            fill={getTrait(k)!.color}
            fillOpacity={0.25 + w * 0.6}
          />
        );
      })}
    </svg>
  );
}
/** A filled radar silhouette of the trait profile, used as a faint card background. */
export function ProfileSilhouette({
  values,
  className = "",
}: {
  values: number[];
  className?: string;
}) {
  const { t: tx, localeTag } = useLocale();
  const pts = radarPoints(values, 100, 0.08);
  return (
    <svg
      viewBox="0 0 100 100"
      className={`pointer-events-none ${className}`}
      aria-hidden
    >
      <polygon
        points={pts.map((p) => p.join(",")).join(" ")}
        fill="var(--accent)"
        fillOpacity={0.07}
        stroke="var(--accent)"
        strokeOpacity={0.18}
      />
    </svg>
  );
}
