"use client";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
import type { CSSProperties } from "react";
import {
  MAX_TRAITS_PER_ITEM,
  TRAITS,
  getTrait,
  type TraitKey,
} from "@habit-fire/core";
import { TraitIcon } from "../art/TraitIcon";
/**
 * Pick the traits a habit or task trains: a grid of toggle buttons (4 per row on phones,
 * 8 on wide screens), up to three at once. Never scrolls sideways; no <select>.
 */
export function TraitPicker({
  value,
  onChange,
  label = "Trains",
  hint = true,
}: {
  value: readonly string[];
  onChange: (next: TraitKey[]) => void;
  label?: string;
  hint?: boolean;
}) {
  const { t: tx, localeTag } = useLocale();
  const selected = value.filter((v): v is TraitKey => Boolean(getTrait(v)));
  const full = selected.length >= MAX_TRAITS_PER_ITEM;
  function toggle(key: TraitKey) {
    if (selected.includes(key)) onChange(selected.filter((k) => k !== key));
    else if (!full) onChange([...selected, key]);
  }
  return (
    <div className="flex flex-col gap-1">
      <span className="flex items-baseline justify-between gap-2 text-xs text-zinc-400">
        {<LocaleText text={label} />}
        <span className="text-[11px] text-zinc-500">
          {selected.length}/{MAX_TRAITS_PER_ITEM}
        </span>
      </span>
      <div
        className="trait-grid"
        role="group"
        aria-label={typeof label === "string" ? tx(label) : undefined}
        data-no-swipe
      >
        {TRAITS.map((t) => {
          const on = selected.includes(t.key);
          return (
            <button
              key={t.key}
              type="button"
              aria-pressed={on}
              disabled={!on && full}
              title={`${tx(t.name)}: ${tx(t.examples)}`}
              onClick={() => toggle(t.key)}
              className={`trait-toggle ${on ? "trait-toggle-on" : ""}`}
              style={{ "--trait": t.color } as CSSProperties}
            >
              <TraitIcon
                trait={t.key}
                size={18}
                color={on ? t.color : "currentColor"}
              />
              <span className="truncate">{tx(t.short)}</span>
            </button>
          );
        })}
      </div>
      {hint && (
        <span className="text-[11px] text-zinc-500">
          {selected.length === 0
            ? tx("Pick what this builds. XP goes to these traits.")
            : selected.length === 1
              ? `${tx("All XP goes to")} ${tx(getTrait(selected[0]!)!.short)}.`
              : `${tx("Each trait gets")} ${selected.length === 2 ? "70" : "55"}% XP.`}
        </span>
      )}
    </div>
  );
}
/** Compact inline trait marks for list rows: coloured icons with an optional name. */
export function TraitChips({
  traits,
  showNames = false,
  size = 14,
}: {
  traits: readonly string[];
  showNames?: boolean;
  size?: number;
}) {
  const { t: tx, localeTag } = useLocale();
  const list = traits.map((k) => getTrait(k)).filter(Boolean);
  if (list.length === 0) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {list.map((t) => (
        <span
          key={t!.key}
          className="trait-chip"
          style={{ "--trait": t!.color } as CSSProperties}
          title={tx(t!.name)}
        >
          <TraitIcon trait={t!.key} size={size} />
          {showNames && <span>{tx(t!.short)}</span>}
        </span>
      ))}
    </span>
  );
}
