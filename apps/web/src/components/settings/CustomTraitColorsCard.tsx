"use client";

import { useState, type CSSProperties } from "react";
import { ChevronDown } from "lucide-react";
import { ColorPicker } from "@/components/ui/ColorPicker";
import { FLAT_ICONS } from "@/components/ui/flatIcons";
import { useToast } from "@/components/Toasts";
import { api } from "@/lib/api";
import { refreshCustomTraits, useCustomTraits } from "@/lib/customTraits";
import { themedColor } from "@/lib/palette";
import { useI18n } from "@/lib/i18n";

/** The user's own trait types: each shows its colour as one dot; tapping it opens the picker. */
export function CustomTraitColorsCard() {
  const { m } = useI18n();
  const toast = useToast();
  const all = useCustomTraits();
  const [open, setOpen] = useState<string | null>(null);

  async function pick(id: string, name: string, color: string) {
    setOpen(null);
    try {
      await api(`/api/custom-traits/${id}`, { method: "PATCH", body: { color } });
      refreshCustomTraits();
      toast("info", m.settings.colorSaved(name));
    } catch (err) {
      toast("error", (err as Error).message);
    }
  }

  return (
    <section className="card flex flex-col gap-3 p-4">
      <div>
        <h2 className="eyebrow">{m.settings.customTraits}</h2>
        <p className="mt-1 text-[11px] text-zinc-500">{m.settings.customTraitsHint}</p>
      </div>
      {all.length === 0 ? (
        <p className="py-1 text-sm text-zinc-500">{m.settings.noCustomTraits}</p>
      ) : (
        <ul className="grid gap-x-6 gap-y-1 lg:grid-cols-2">
          {all.map((c) => {
            const Icon = FLAT_ICONS[c.icon] ?? FLAT_ICONS.spark!;
            const isOpen = open === c.id;
            const color = themedColor(c.color);
            return (
              <li key={c.id} className="flex flex-col gap-2 py-1">
                <div className="flex items-center justify-between gap-3">
                  <span className="flex min-w-0 items-center gap-2">
                    <Icon className="h-[1.125rem] w-[1.125rem] shrink-0" style={{ color }} strokeWidth={1.9} />
                    <span className="truncate text-sm font-medium" style={{ color }}>
                      {c.name}
                    </span>
                  </span>
                  <button
                    type="button"
                    className="trait-color-btn"
                    aria-expanded={isOpen}
                    aria-label={m.settings.colorFor(c.name)}
                    title={m.settings.colorFor(c.name)}
                    style={{ "--sw": color } as CSSProperties}
                    onClick={() => setOpen(isOpen ? null : c.id)}
                  >
                    <span className="trait-color-dot" aria-hidden />
                    <ChevronDown className={`h-4 w-4 text-zinc-500 transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden />
                  </button>
                </div>
                {isOpen && (
                  <div className="animate-fade pb-1">
                    <ColorPicker label={m.settings.colorFor(c.name)} value={c.color} onChange={(hex) => void pick(c.id, c.name, hex)} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
