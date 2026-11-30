"use client";

import { useState, type CSSProperties, type FormEvent } from "react";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import { MAX_TRAITS_PER_ITEM, TRAITS, getTrait, traitName, traitShort, type TraitKey } from "@habit-fire/core";
import { useT } from "@/lib/i18n";
import { api, type CustomTrait } from "@/lib/api";
import { refreshCustomTraits, resolveTraits, useCustomTraits } from "@/lib/customTraits";
import { themedColor, traitColor } from "@/lib/palette";
import { useToast } from "../Toasts";
import { TraitIcon } from "../art/TraitIcon";
import { FLAT_ICONS, ICON_COLORS } from "../ui/flatIcons";

/** Colours a custom type can take: the chromatic flat-icon colours (no white or grey). */
const CUSTOM_COLORS = ICON_COLORS.slice(1, -1);

/**
 * Pick the trait types a habit or task trains: the eight base traits, the user's own types,
 * and a "+" tile to make a new one (name, flat icon, colour, and the base trait its XP counts
 * toward). Up to three at once. A grid of toggles, 4 per row on phones, 8 on wide screens.
 *
 * `onChange` gets the base traits to store (picked directly plus each custom type's base) and
 * the custom type ids. Without `onChange`'s second use (no `customValue`), custom types are hidden.
 */
export function TraitPicker({
  value,
  customValue,
  onChange,
  label,
  hint = true,
}: {
  value: readonly string[];
  customValue?: readonly string[];
  onChange: (traits: TraitKey[], customTraits: string[]) => void;
  label?: string;
  hint?: boolean;
}) {
  const m = useT();
  const all = useCustomTraits();
  const [editing, setEditing] = useState<CustomTrait | "new" | null>(null);
  label ??= m.traitPicker.label;
  const withCustom = customValue !== undefined;
  const chosenCustom = (customValue ?? []).filter((id) => all.some((c) => c.id === id) || all.length === 0);
  const implied = new Set(chosenCustom.map((id) => all.find((c) => c.id === id)?.baseTrait).filter(Boolean));
  const direct = value.filter((v): v is TraitKey => Boolean(getTrait(v)) && !implied.has(v));
  const count = direct.length + chosenCustom.length;
  const full = count >= MAX_TRAITS_PER_ITEM;
  const shownTraits = resolveTraits(direct, chosenCustom, all);

  function emit(nextDirect: readonly string[], nextCustom: string[]) {
    onChange(resolveTraits(nextDirect, nextCustom, all), nextCustom);
  }
  function toggle(key: TraitKey) {
    if (direct.includes(key)) emit(direct.filter((k) => k !== key), chosenCustom);
    else if (!full) emit([...direct, key], chosenCustom);
  }
  function toggleCustom(id: string) {
    if (chosenCustom.includes(id)) emit(direct, chosenCustom.filter((k) => k !== id));
    else if (!full) emit(direct, [...chosenCustom, id]);
  }

  return (
    <div className="flex flex-col gap-1">
      <span className="flex items-baseline justify-between gap-2 text-xs text-zinc-400">
        {label}
        <span className="text-[11px] text-zinc-500">
          {count}/{MAX_TRAITS_PER_ITEM}
        </span>
      </span>
      <div className="trait-grid" role="group" aria-label={label} data-no-swipe>
        {TRAITS.map((t) => {
          const on = direct.includes(t.key);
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
        {withCustom &&
          all.map((c) => {
            const on = chosenCustom.includes(c.id);
            const Icon = FLAT_ICONS[c.icon] ?? FLAT_ICONS.spark!;
            const color = themedColor(c.color);
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={on}
                disabled={!on && full}
                title={`${c.name} · ${traitShort(m, c.baseTrait as TraitKey)}`}
                onClick={() => toggleCustom(c.id)}
                className={`trait-toggle ${on ? "trait-toggle-on" : ""}`}
                style={{ "--trait": color } as CSSProperties}
              >
                <Icon className="h-[18px] w-[18px]" style={{ color: on ? color : undefined }} strokeWidth={1.75} />
                <span className="truncate">{c.name}</span>
              </button>
            );
          })}
        {withCustom && (
          <button
            type="button"
            className={`trait-toggle ${editing ? "trait-toggle-on" : ""}`}
            style={{ "--trait": "var(--accent)" } as CSSProperties}
            aria-expanded={editing !== null}
            aria-label={m.traitPicker.add}
            title={m.traitPicker.add}
            onClick={() => setEditing(editing ? null : "new")}
          >
            {editing ? <X className="h-[18px] w-[18px]" /> : <Plus className="h-[18px] w-[18px]" />}
            <span className="truncate">{all.length > 0 && !editing ? m.traitPicker.custom : m.traitPicker.add}</span>
          </button>
        )}
      </div>
      {editing && (
        <CustomTraitPanel
          key={editing === "new" ? "new" : editing.id}
          editing={editing}
          all={all}
          onEdit={setEditing}
          onDone={(created) => {
            setEditing(null);
            if (created && !full) emit(direct, [...chosenCustom, created.id]);
          }}
        />
      )}
      {hint && (
        <span className="text-[11px] text-zinc-500">
          {shownTraits.length === 0
            ? m.traitPicker.pick
            : shownTraits.length === 1
              ? m.traitPicker.allTo(traitShort(m, shownTraits[0]!))
              : m.traitPicker.split(shownTraits.length === 2 ? 70 : 55)}
        </span>
      )}
    </div>
  );
}

/** Make or edit one custom trait type, with the user's existing types listed below to edit or delete. */
function CustomTraitPanel({
  editing,
  all,
  onEdit,
  onDone,
}: {
  editing: CustomTrait | "new";
  all: readonly CustomTrait[];
  onEdit: (c: CustomTrait | "new") => void;
  onDone: (created?: CustomTrait) => void;
}) {
  const m = useT();
  const toast = useToast();
  const current = editing === "new" ? null : editing;
  const [name, setName] = useState(current?.name ?? "");
  const [icon, setIcon] = useState(current?.icon ?? "spark");
  const [color, setColor] = useState<string>(current?.color ?? CUSTOM_COLORS[0]!);
  const [base, setBase] = useState<TraitKey>((current?.baseTrait as TraitKey) ?? "body");
  const [busy, setBusy] = useState(false);

  async function save(e?: FormEvent) {
    e?.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      const body = { name: name.trim(), icon, color, baseTrait: base };
      if (current) {
        await api(`/api/custom-traits/${current.id}`, { method: "PATCH", body });
        refreshCustomTraits();
        onDone();
      } else {
        const res = await api<{ customTrait: CustomTrait }>("/api/custom-traits", { body });
        refreshCustomTraits();
        onDone(res.customTrait);
      }
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(c: CustomTrait) {
    if (!window.confirm(m.traitPicker.confirmRemove(c.name))) return;
    try {
      await api(`/api/custom-traits/${c.id}`, { method: "DELETE" });
      refreshCustomTraits();
      if (current?.id === c.id) onEdit("new");
    } catch (err) {
      toast("error", (err as Error).message);
    }
  }

  return (
    <div className="animate-fade flex flex-col gap-3 rounded-xl border border-line bg-base p-3" data-no-swipe>
      <p className="eyebrow">{current ? m.traitPicker.editType : m.traitPicker.newType}</p>
      <div className="flex items-center gap-2">
        <span
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
          style={{ background: `color-mix(in srgb, ${themedColor(color)} 14%, transparent)`, color: themedColor(color) }}
          aria-hidden
        >
          {(() => {
            const Icon = FLAT_ICONS[icon] ?? FLAT_ICONS.spark!;
            return <Icon className="h-5 w-5" strokeWidth={1.9} />;
          })()}
        </span>
        <input
          className="input"
          value={name}
          maxLength={40}
          placeholder={m.traitPicker.namePlaceholder}
          aria-label={m.traitPicker.name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && void save(e as unknown as FormEvent)}
        />
      </div>

      <div className="flex flex-col gap-1">
        <span className="meta">{m.traitPicker.icon}</span>
        <div className="grid grid-cols-8 gap-1 sm:grid-cols-12" role="group" aria-label={m.traitPicker.icon}>
          {Object.entries(FLAT_ICONS).map(([key, Icon]) => (
            <button
              key={key}
              type="button"
              aria-pressed={icon === key}
              aria-label={key}
              onClick={() => setIcon(key)}
              className={`tap flex aspect-square items-center justify-center rounded-lg ${icon === key ? "bg-white/[0.1] text-zinc-100" : "text-zinc-400 hover:bg-white/[0.05]"}`}
              style={icon === key ? { color: themedColor(color) } : undefined}
            >
              <Icon className="h-4 w-4" strokeWidth={1.9} />
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <span className="meta">{m.traitPicker.color}</span>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={m.traitPicker.color}>
          {CUSTOM_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={color === c}
              aria-label={c}
              onClick={() => setColor(c)}
              className={`h-7 w-7 rounded-full border-2 transition-transform ${color === c ? "scale-110 border-zinc-200" : "border-transparent"}`}
              style={{ background: themedColor(c) }}
            />
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <span className="meta">{m.traitPicker.base}</span>
        <div className="grid grid-cols-4 gap-1 sm:grid-cols-8" role="radiogroup" aria-label={m.traitPicker.base}>
          {TRAITS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="radio"
              aria-checked={base === t.key}
              onClick={() => setBase(t.key)}
              className={`trait-toggle min-h-11 ${base === t.key ? "trait-toggle-on" : ""}`}
              style={{ "--trait": traitColor(t.key) } as CSSProperties}
            >
              <TraitIcon trait={t.key} size={16} color={base === t.key ? traitColor(t.key) : "currentColor"} />
              <span className="truncate">{traitShort(m, t.key)}</span>
            </button>
          ))}
        </div>
        <span className="text-[11px] text-zinc-500">{m.traitPicker.baseHint}</span>
      </div>

      <div className="flex items-center gap-2">
        <button type="button" className="btn btn-primary" disabled={busy || !name.trim()} onClick={() => void save()}>
          {current ? m.traitPicker.save : m.traitPicker.create}
        </button>
        {current && (
          <button type="button" className="btn btn-ghost" onClick={() => onEdit("new")}>
            <Plus className="h-4 w-4" /> {m.traitPicker.newType}
          </button>
        )}
      </div>

      {all.length > 0 && (
        <div className="flex flex-col gap-1 border-t border-line pt-2">
          <span className="meta">{m.traitPicker.custom}</span>
          <ul className="flex flex-col">
            {all.map((c) => {
              const Icon = FLAT_ICONS[c.icon] ?? FLAT_ICONS.spark!;
              return (
                <li key={c.id} className="flex items-center gap-2 py-1">
                  <Icon className="h-4 w-4 shrink-0" style={{ color: themedColor(c.color) }} strokeWidth={1.9} />
                  <span className="min-w-0 flex-1 truncate text-sm">{c.name}</span>
                  <span className="meta shrink-0">{traitShort(m, c.baseTrait as TraitKey)}</span>
                  <button type="button" className="icon-btn" aria-label={`${m.traitPicker.editType}: ${c.name}`} onClick={() => onEdit(c)}>
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" className="icon-btn icon-btn-danger" aria-label={`${m.traitPicker.remove}: ${c.name}`} onClick={() => remove(c)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

/**
 * Compact inline trait marks for list rows: coloured icons with an optional name. Custom types
 * show first with their own icon and colour; a base trait implied by one of them is not repeated.
 */
export function TraitChips({
  traits,
  customTraits = [],
  showNames = false,
  size = 14,
}: {
  traits: readonly string[];
  customTraits?: readonly string[];
  showNames?: boolean;
  size?: number;
}) {
  const m = useT();
  const all = useCustomTraits();
  const custom = customTraits.map((id) => all.find((c) => c.id === id)).filter((c): c is CustomTrait => Boolean(c));
  const implied = new Set(custom.map((c) => c.baseTrait));
  const list = traits.filter((k) => !implied.has(k)).map((k) => getTrait(k)).filter(Boolean);
  if (list.length === 0 && custom.length === 0) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {custom.map((c) => {
        const Icon = FLAT_ICONS[c.icon] ?? FLAT_ICONS.spark!;
        return (
          <span key={c.id} className="trait-chip" style={{ "--trait": themedColor(c.color) } as CSSProperties} title={`${c.name} · ${traitName(m, c.baseTrait as TraitKey)}`}>
            <Icon style={{ width: size, height: size }} strokeWidth={1.9} />
            {showNames && <span>{c.name}</span>}
          </span>
        );
      })}
      {list.map((t) => (
        <span key={t!.key} className="trait-chip" style={{ "--trait": traitColor(t!.key) } as CSSProperties} title={traitName(m, t!.key)}>
          <TraitIcon trait={t!.key} size={size} />
          {showNames && <span>{traitShort(m, t!.key)}</span>}
        </span>
      ))}
    </span>
  );
}
