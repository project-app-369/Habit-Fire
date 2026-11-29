import { Skull } from "lucide-react";
import { GameArt, artEntry, artSrc, type MapNode } from "./GameArt";

/**
 * Isometric low-poly region with a road of stops. The companion stands on the stop that
 * matches the progress, cleared stops glow, and the boss waits on the last one.
 * The map scales with the card width, so it never scrolls sideways.
 */
export function JourneyMap({
  mapKey,
  progress,
  heroKey,
  bossKey,
  title,
  subtitle,
  defeated = false,
  className = "",
}: {
  mapKey: string;
  /** 0..1 along the road. */
  progress: number;
  heroKey: string;
  bossKey?: string;
  title: string;
  subtitle: string;
  defeated?: boolean;
  className?: string;
}) {
  const map = artEntry(mapKey);
  const nodes: MapNode[] = map?.meta.nodes ?? [];
  const W = map?.width ?? 480;
  const H = map?.height ?? 320;
  const last = Math.max(0, nodes.length - 1);
  const at = Math.min(last, Math.floor(Math.max(0, Math.min(1, progress)) * last + 1e-6));
  const here = nodes[at];
  const bossNode = nodes.find((n) => n.boss) ?? nodes[last];
  const pct = (n: { x: number; y: number }) => ({ left: `${(n.x / W) * 100}%`, top: `${(n.y / H) * 100}%` });

  return (
    <figure className={`card relative overflow-hidden !bg-obsidian ${className}`}>
      <div className="relative w-full" style={{ aspectRatio: `${W} / ${H}` }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- animated SVG */}
        <img src={artSrc(mapKey)} alt="" aria-hidden className="absolute inset-0 h-full w-full select-none" draggable={false} decoding="async" />

        {nodes.map((n) =>
          n.index < at || (defeated && n.boss) ? (
            <span
              key={n.index}
              className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gold shadow-[0_0_10px_3px_rgb(255_184_77/0.55)]"
              style={pct(n)}
              aria-hidden
            />
          ) : null,
        )}

        {bossKey && bossNode && (
          <div className="absolute w-[24%] -translate-x-1/2 -translate-y-[88%]" style={pct(bossNode)}>
            <GameArt name={bossKey} className={`h-auto w-full drop-shadow-[0_6px_10px_rgb(0_0_0/0.6)] ${defeated ? "opacity-40 grayscale" : ""}`} />
            {defeated && (
              <span className="absolute inset-0 flex items-center justify-center">
                <Skull className="h-6 w-6 text-gold drop-shadow" />
              </span>
            )}
          </div>
        )}

        {here && (
          <div className="absolute w-[15%] -translate-x-1/2 -translate-y-[92%] transition-[left,top] duration-700 ease-out" style={pct(here)}>
            <GameArt name={heroKey} className="h-auto w-full drop-shadow-[0_6px_8px_rgb(0_0_0/0.6)]" priority />
          </div>
        )}
      </div>
      <figcaption className="flex items-center justify-between gap-2 border-t border-slag bg-forge/80 px-3 py-2 text-xs">
        <span className="min-w-0 truncate font-semibold text-zinc-200">{title}</span>
        <span className="shrink-0 text-zinc-400">{subtitle}</span>
      </figcaption>
    </figure>
  );
}
