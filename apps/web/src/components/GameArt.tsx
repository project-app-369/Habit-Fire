import type { CSSProperties } from "react";
import { bossFromQuestTitle, type FlameStage } from "@habit-fire/core";
import manifest from "../../../../assets/manifest.json";

/*
 * The low-poly 3D models live in the repo-root assets/ bundle. Their SVG files are copied to
 * public/game by scripts/sync-game-assets.mjs, so each one is a cached static file and its
 * built-in CSS animation (idle bob, flame flicker, wing flaps...) plays inside a plain <img>.
 * Animations stop on their own when the viewer has reduce motion turned on.
 */

export interface MapNode {
  index: number;
  x: number;
  y: number;
  boss: boolean;
}

interface Entry {
  key: string;
  category: string;
  name: string;
  description: string;
  width: number;
  height: number;
  file: string;
  meta: { animations: string[]; nodes?: MapNode[]; role?: string; attribute?: string; flameSkin?: string; group?: string };
}

const ENTRIES = manifest.assets as Entry[];
const BY_KEY = new Map(ENTRIES.map((a) => [a.key, a]));

export function artEntry(key: string): Entry | undefined {
  return BY_KEY.get(key);
}

export function artSrc(key: string): string {
  const entry = BY_KEY.get(key);
  return entry ? `/game/${entry.file.replace(/^svg\//, "")}` : "/icon.svg";
}

export type Attribute = "vitality" | "focus" | "craft" | "mind";

export const HERO_FOR: Record<Attribute, string> = {
  craft: "forgewright",
  vitality: "ironheart",
  focus: "ember_ranger",
  mind: "ash_sage",
};

/** Cinder companion recoloured for the equipped flame skin. */
export function cinderKey(flameSkinKey: string | undefined): string {
  if (!flameSkinKey || flameSkinKey === "classic_ember") return "cinder";
  return BY_KEY.has(`cinder_${flameSkinKey}`) ? `cinder_${flameSkinKey}` : "cinder";
}

export const flameStageKey = (stage: FlameStage | string) => `flame_${stage}`;

export const attrKey = (attribute: string) => (BY_KEY.has(`attr_${attribute}`) ? `attr_${attribute}` : "attr_focus");

export function bossKeyFromTitle(title: string): string | undefined {
  return bossFromQuestTitle(title)?.key;
}

const MAP_FOR_BOSS: Record<string, string> = {
  procrastination_wyrm: "map_wyrm_caldera",
  slag_golem: "map_ashen_wastes",
  ash_wraith: "map_ashen_wastes",
  burnout_hydra: "map_ember_vale",
};

/** The region shown on the journey card: the boss's lair this week, otherwise one picked by level. */
export function journeyMapKey(bossKey: string | undefined, level: number): string {
  if (bossKey && MAP_FOR_BOSS[bossKey]) return MAP_FOR_BOSS[bossKey]!;
  return level >= 10 ? "map_wyrm_caldera" : level >= 5 ? "map_ashen_wastes" : "map_ember_vale";
}

/** The strongest attribute (ties go to the first in the list), used to pick the hero portrait. */
export function topAttribute(xp: Record<Attribute, number>): Attribute {
  const order: Attribute[] = ["focus", "craft", "vitality", "mind"];
  return order.reduce((best, a) => ((xp[a] ?? 0) > (xp[best] ?? 0) ? a : best), order[0]!);
}

/**
 * One animated low-poly model. `size` sets the box; the art keeps its aspect ratio.
 * Decorative by default (empty alt) because every place it is used also shows the name in text.
 */
export function GameArt({
  name,
  size,
  width,
  height,
  className = "",
  style,
  alt = "",
  priority = false,
}: {
  name: string;
  size?: number;
  width?: number;
  height?: number;
  className?: string;
  style?: CSSProperties;
  alt?: string;
  priority?: boolean;
}) {
  const entry = BY_KEY.get(name);
  const w = width ?? size ?? entry?.width ?? 96;
  const h = height ?? (size != null && entry ? Math.round((size * entry.height) / entry.width) : size) ?? entry?.height ?? 96;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- animated SVG, no optimisation needed
    <img
      src={artSrc(name)}
      width={w}
      height={h}
      alt={alt}
      aria-hidden={alt ? undefined : true}
      draggable={false}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      className={`pointer-events-none select-none ${className}`}
      style={style}
    />
  );
}
