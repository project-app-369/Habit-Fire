"use client";

import { useState, type CSSProperties } from "react";
import { ChevronDown, RotateCcw } from "lucide-react";
import { TRAITS, traitName } from "@habit-fire/core";
import { TraitIcon } from "@/components/art/TraitIcon";
import { ColorPicker } from "@/components/ui/ColorPicker";
import { applyTraitColors, refreshAppearance } from "@/components/Appearance";
import { useToast } from "@/components/Toasts";
import { api, type ProfileData } from "@/lib/api";
import { builtInTraitColor, traitColor } from "@/lib/palette";
import { useI18n } from "@/lib/i18n";

type User = ProfileData["user"];

/**
 * One row per trait: its icon and name in the trait's current colour, then the built-in colour and
 * the palette. A pick is saved to the account and applied at once, so every icon, name, chart and
 * habit drawn in that trait's colour changes with it.
 */
export function TraitColorsCard({ colors, onSaved }: { colors: Record<string, string>; onSaved: (u: User) => void }) {
  const { m } = useI18n();
  const toast = useToast();
  const [current, setCurrent] = useState<Record<string, string>>(colors);
  /** The trait whose palette is open; only one at a time. */
  const [open, setOpen] = useState<string | null>(null);

  async function save(next: Record<string, string>, message: string) {
    const before = current;
    setCurrent(next);
    applyTraitColors(next);
    try {
      const res = await api<{ user: User }>("/api/settings", { method: "PATCH", body: { traitColors: next } });
      onSaved(res.user);
      refreshAppearance();
      toast("info", message);
    } catch (err) {
      setCurrent(before);
      applyTraitColors(before);
      toast("error", (err as Error).message);
    }
  }

  const pick = (key: string, hex: string | null) => {
    const next = { ...current };
    if (hex) next[key] = hex;
    else delete next[key];
    setOpen(null);
    void save(next, m.settings.colorSaved(traitName(m, key)));
  };

  const customised = Object.keys(current).length > 0;

  return (
    <section className="card flex flex-col gap-3 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="eyebrow">{m.settings.traitColors}</h2>
          <p className="mt-1 text-[11px] text-zinc-500">{m.settings.traitColorsHint}</p>
        </div>
        {customised && (
          <button type="button" className="btn btn-ghost shrink-0 px-2.5 py-1.5 text-xs" onClick={() => void save({}, m.settings.colorsReset)}>
            <RotateCcw className="h-3.5 w-3.5" /> {m.settings.resetColors}
          </button>
        )}
      </div>
      <ul className="grid gap-x-6 gap-y-1 lg:grid-cols-2">
        {TRAITS.map((t) => {
          const name = traitName(m, t.key);
          const mine = current[t.key];
          const isOpen = open === t.key;
          return (
            <li key={t.key} className="flex flex-col gap-2 py-1">
              <div className="flex items-center justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2">
                  <TraitIcon trait={t.key} size={18} />
                  <span className="truncate text-sm font-medium" style={{ color: traitColor(t.key) }}>
                    {name}
                  </span>
                </span>
                <button
                  type="button"
                  className="trait-color-btn"
                  aria-expanded={isOpen}
                  aria-label={m.settings.colorFor(name)}
                  title={m.settings.colorFor(name)}
                  style={{ "--sw": traitColor(t.key) } as CSSProperties}
                  onClick={() => setOpen(isOpen ? null : t.key)}
                >
                  <span className="trait-color-dot" aria-hidden />
                  <ChevronDown className={`h-4 w-4 text-zinc-500 transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden />
                </button>
              </div>
              {isOpen && (
                <div className="animate-fade pb-1">
                  <ColorPicker
                    label={m.settings.colorFor(name)}
                    value={mine ?? null}
                    builtIn={builtInTraitColor(t.key)}
                    onBuiltIn={() => (mine ? pick(t.key, null) : setOpen(null))}
                    onChange={(hex) => pick(t.key, hex)}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
