"use client";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
import { useState, type CSSProperties } from "react";
import { Plus } from "lucide-react";
import { IconField } from "../ui/IconPicker";
import { useTraitCatalog } from "./TraitCatalog";
import {
  MAX_TRAITS_PER_ITEM,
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
  label = "Trait category",
  hint = true,
}: {
  value: readonly string[];
  onChange: (next: TraitKey[]) => void;
  label?: string;
  hint?: boolean;
}) {
  const { t: tx, localeTag } = useLocale();
  const { traits: catalog, getTrait, add } = useTraitCatalog();
  const vi = localeTag.startsWith("vi");
  const [creating, setCreating] = useState(false),
    [name, setName] = useState(""),
    [color, setColor] = useState("#818cf8"),
    [icon, setIcon] = useState<string | null>(null),
    [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  async function create() {
    if (!name.trim() || saving) return;
    setSaving(true);
    setError("");
    try {
      const trait = await add({ name: name.trim(), color, icon });
      if (selected.length < MAX_TRAITS_PER_ITEM)
        onChange([...selected, trait.key]);
      setCreating(false);
      setName("");
    } catch (e) {
      setError(tx((e as Error).message));
    } finally {
      setSaving(false);
    }
  }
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
        {catalog.map((t) => {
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
        <button
          type="button"
          className="trait-toggle trait-add"
          onClick={() => setCreating(!creating)}
          aria-expanded={creating}
        >
          <Plus size={18} />
          <span>{vi ? "Thêm loại" : "Add type"}</span>
        </button>
      </div>
      {creating && (
        <div
          className="trait-create"
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void create();
            }
          }}
        >
          <IconField
            value={icon}
            onChange={(value) => {
              setIcon(value);
              const hex = /#[0-9a-f]{6}/i.exec(value ?? "")?.[0];
              if (hex) setColor(hex);
            }}
          >
            <input
              className="input"
              aria-label={vi ? "Tên loại trait" : "Trait type name"}
              placeholder={vi ? "Tên loại trait" : "Trait type name"}
              maxLength={40}
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={saving}
            />
          </IconField>
          <label>
            {vi ? "Màu" : "Colour"}
            <input
              type="color"
              value={color}
              onChange={(e) => {
                const next = e.target.value;
                setColor(next);
                setIcon((old) =>
                  old?.startsWith("f:")
                    ? old.replace(/#[0-9a-f]{6}$/i, next)
                    : old,
                );
              }}
              aria-label={vi ? "Màu trait" : "Trait colour"}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <button
            type="button"
            className="btn btn-primary"
            disabled={!name.trim() || saving}
            onClick={() => void create()}
          >
            {saving ? tx("Saving…") : tx("Add")}
          </button>
        </div>
      )}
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
  const { getTrait } = useTraitCatalog();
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
