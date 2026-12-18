import { Lock } from "lucide-react";
import { GameArt, artEntry } from "@/components/GameArt";

const REGIONS = [
  { key: "map_ember_vale", need: 0 },
  { key: "map_ashen_wastes", need: 7 },
  { key: "map_wyrm_caldera", need: 30 },
] as const;

/** The three journey regions; each opens once the longest daily streak reaches its mark. */
export function JourneyRegions({ longest }: { longest: number }) {
  return (
    <section className="card flex flex-col gap-3 p-4">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Journey regions</h2>
      <ul className="grid grid-cols-3 gap-2 sm:gap-3">
        {REGIONS.map((r) => {
          const open = longest >= r.need;
          const entry = artEntry(r.key);
          return (
            <li key={r.key} className="flex min-w-0 flex-col gap-1">
              <div className={`relative overflow-hidden rounded-lg border ${open ? "border-ember/40" : "border-slag"}`}>
                <GameArt name={r.key} className={`h-auto w-full ${open ? "" : "opacity-30 grayscale"}`} />
                {!open && (
                  <span className="absolute inset-0 flex items-center justify-center">
                    <Lock className="h-5 w-5 text-zinc-400" />
                  </span>
                )}
              </div>
              <p className={`truncate text-[11px] font-semibold ${open ? "text-zinc-200" : "text-zinc-500"}`}>{entry?.name}</p>
              <p className="-mt-1 text-[10px] text-zinc-500">{open ? "Unlocked" : `${r.need}-day streak`}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
