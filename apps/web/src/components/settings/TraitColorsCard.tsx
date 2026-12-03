"use client";

import { useState, type CSSProperties } from "react";
import { Check, ChevronDown, RotateCcw } from "lucide-react";
import { TRAITS, traitName } from "@habit-fire/core";
import { TraitIcon } from "@/components/art/TraitIcon";
import { ICON_COLORS } from "@/components/ui/flatIcons";
import { applyTraitColors, refreshAppearance } from "@/components/Appearance";
import { useToast } from "@/components/Toasts";
import { api, type ProfileData } from "@/lib/api";
import { builtInTraitColor, themedColor, traitColor } from "@/lib/palette";
import { useI18n } from "@/lib/i18n";

type User = ProfileData["user"];

/** The picker offers the chromatic icon colours (white and stone read as "no colour" next to a trait). */
const CHOICES = ICON_COLORS.filter((c) => c !== "#f5f5f4" && c !== "#a8a29e");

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
                <div className="animate-fade grid grid-cols-11 gap-1 pb-1 sm:gap-1.5" role="radiogroup" aria-label={m.settings.colorFor(name)} data-no-swipe>
                  <Swatch color={builtInTraitColor(t.key)} on={!mine} label={m.settings.builtIn} onClick={() => (mine ? pick(t.key, null) : setOpen(null))} builtIn />
                  {CHOICES.map((hex) => (
                    <Swatch key={hex} color={themedColor(hex)} on={mine?.toLowerCase() === hex} label={hex} onClick={() => (mine?.toLowerCase() !== hex ? pick(t.key, hex) : setOpen(null))} />
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Swatch({ color, on, label, onClick, builtIn = false }: { color: string; on: boolean; label: string; onClick: () => void; builtIn?: boolean }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      aria-label={label}
      title={label}
      onClick={onClick}
      className="trait-swatch"
      data-on={on}
      data-builtin={builtIn || undefined}
      style={{ "--sw": color } as CSSProperties}
    >
      {on && <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />}
    </button>
  );
}
