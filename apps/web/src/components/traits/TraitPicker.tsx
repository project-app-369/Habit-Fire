"use client";

import type { CSSProperties } from "react";
import { MAX_TRAITS_PER_ITEM, TRAITS, getTrait, traitName, traitShort, type TraitKey } from "@habit-fire/core";
import { useT } from "@/lib/i18n";
import { TraitIcon } from "../art/TraitIcon";
import { traitColor } from "@/lib/palette";

/**
 * Pick the traits a habit or task trains: a grid of toggle buttons (4 per row on phones,
 * 8 on wide screens), up to three at once. Never scrolls sideways; no <select>.
 */
export function TraitPicker({
  value,
  onChange,
  label,
  hint = true,
}: {
  value: readonly string[];
  onChange: (next: TraitKey[]) => void;
  label?: string;
  hint?: boolean;
}) {
  const m = useT();
  label ??= m.traitPicker.label;
  const selected = value.filter((v): v is TraitKey => Boolean(getTrait(v)));
  const full = selected.length >= MAX_TRAITS_PER_ITEM;

  function toggle(key: TraitKey) {
    if (selected.includes(key)) onChange(selected.filter((k) => k !== key));
    else if (!full) onChange([...selected, key]);
  }

  return (
    <div className="flex flex-col gap-1">
      <span className="flex items-baseline justify-between gap-2 text-xs text-zinc-400">
        {label}
        <span className="text-[11px] text-zinc-500">
          {selected.length}/{MAX_TRAITS_PER_ITEM}
        </span>
      </span>
      <div className="trait-grid" role="group" aria-label={label} data-no-swipe>
        {TRAITS.map((t) => {
          const on = selected.includes(t.key);
          return (
            <button
              key={t.key}
              type="button"
              aria-pressed={on}
              disabled={!on && full}
              title={`${traitName(m, t.key)}: ${m.traits[t.key].examples}`}
              onClick={() => toggle(t.key)}
              className={`trait-toggle ${on ? "trait-toggle-on" : ""}`}
              style={{ "--trait": traitColor(t.key) } as CSSProperties}
            >
              <TraitIcon trait={t.key} size={18} color={on ? traitColor(t.key) : "currentColor"} />
              <span className="truncate">{traitShort(m, t.key)}</span>
            </button>
          );
        })}
      </div>
      {hint && (
        <span className="text-[11px] text-zinc-500">
          {selected.length === 0
            ? m.traitPicker.pick
            : selected.length === 1
              ? m.traitPicker.allTo(traitShort(m, selected[0]!))
              : m.traitPicker.split(selected.length === 2 ? 70 : 55)}
        </span>
      )}
    </div>
  );
}

/** Compact inline trait marks for list rows: coloured icons with an optional name. */
export function TraitChips({ traits, showNames = false, size = 14 }: { traits: readonly string[]; showNames?: boolean; size?: number }) {
  const m = useT();
  const list = traits.map((k) => getTrait(k)).filter(Boolean);
  if (list.length === 0) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {list.map((t) => (
        <span key={t!.key} className="trait-chip" style={{ "--trait": traitColor(t!.key) } as CSSProperties} title={traitName(m, t!.key)}>
          <TraitIcon trait={t!.key} size={size} />
          {showNames && <span>{traitShort(m, t!.key)}</span>}
        </span>
      ))}
    </span>
  );
}
