/**
 * Where the low-poly SVG models live. The web app copies assets/svg to /game, so the default
 * base is "/game". Remotion Studio serves assets/ as its public folder; Root passes
 * staticFile("svg") as the base there.
 */
export const DEFAULT_ART_BASE = "/game";

const FOLDER: Record<string, string> = {
  cinder: "characters",
  forgewright: "characters",
  ironheart: "characters",
  ember_ranger: "characters",
  ash_sage: "characters",
  procrastination_wyrm: "bosses",
  slag_golem: "bosses",
  ash_wraith: "bosses",
  burnout_hydra: "bosses",
};

/** URL of one model by manifest key, e.g. art("/game", "item_trophy"). */
export function art(base: string, key: string): string {
  const folder = FOLDER[key] ?? (key.startsWith("cinder_") ? "characters" : key.startsWith("map_") ? "maps" : "elements");
  return `${base.replace(/\/$/, "")}/${folder}/${key}.svg`;
}
