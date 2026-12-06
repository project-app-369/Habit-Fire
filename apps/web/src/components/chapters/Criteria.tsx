"use client";

import { CRITERION_META, CUSTOM_CRITERION_KINDS, MAX_CRITERIA, clampTarget, criterionText, type CriterionKind } from "@habit-fire/core";
import { Check, Minus, Plus, X } from "lucide-react";
import { useT } from "@/lib/i18n";

/** A criterion as the client edits or shows it. value/met come from the server when measured. */
export interface CriterionItem {
  id: string;
  kind: CriterionKind;
  target: number;
  label?: string;
  done?: boolean;
  metOn?: string | null;
  value?: number;
  met?: boolean;
}

export function newCriterionId() {
  return `c${Math.random().toString(36).slice(2, 8)}`;
}

export function fromTemplate(list: readonly { kind: CriterionKind; target: number }[]): CriterionItem[] {
  return list.map((c, i) => ({ id: `c${i + 1}`, kind: c.kind, target: c.target }));
}

/** What the API takes: no measured fields. */
export function criteriaBody(list: readonly CriterionItem[]) {
  return list.map((c) => ({ id: c.id, kind: c.kind, target: c.target, ...(c.kind === "free" ? { label: c.label ?? "", done: Boolean(c.done) } : {}) }));
}

export function criteriaReady(list: readonly CriterionItem[]) {
  return list.length > 0 && list.every((c) => c.kind !== "free" || (c.label ?? "").trim().length > 0);
}

function Stepper({ kind, value, onChange }: { kind: CriterionKind; value: number; onChange: (n: number) => void }) {
  const m = useT();
  const meta = CRITERION_META[kind];
  if (meta.min === meta.max) return null;
  const unit = m.chapterPlan.units[meta.unit] ?? "";
  return (
    <span className="inline-flex shrink-0 items-center gap-1">
      <button type="button" className="icon-btn h-7 w-7" aria-label="-" onClick={() => onChange(clampTarget(kind, value - meta.step))} disabled={value <= meta.min}>
        <Minus className="h-3.5 w-3.5" />
      </button>
      <span className="min-w-12 text-center text-sm tabular-nums">
        {value}
        {unit}
      </span>
      <button type="button" className="icon-btn h-7 w-7" aria-label="+" onClick={() => onChange(clampTarget(kind, value + meta.step))} disabled={value >= meta.max}>
        <Plus className="h-3.5 w-3.5" />
      </button>
    </span>
  );
}

/** Edit targets, write free criteria, add or remove criteria. */
export function CriteriaEditor({ value, onChange }: { value: CriterionItem[]; onChange: (list: CriterionItem[]) => void }) {
  const m = useT();
  const set = (id: string, patch: Partial<CriterionItem>) => onChange(value.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  const present = new Set(value.map((c) => c.kind));
  const addable = CUSTOM_CRITERION_KINDS.filter((k) => k === "free" || !present.has(k));
  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-col gap-1.5">
        {value.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-line px-2.5 py-2">
            {c.kind === "free" ? (
              <input
                className="input min-w-0 flex-1 py-1.5 text-sm"
                placeholder={m.chapterPlan.freePlaceholder}
                value={c.label ?? ""}
                maxLength={160}
                onChange={(e) => set(c.id, { label: e.target.value })}
              />
            ) : (
              <span className="min-w-0 flex-1 text-sm">
                {CRITERION_META[c.kind].min === CRITERION_META[c.kind].max ? criterionText(m, c) : m.chapterPlan.kindNames[c.kind]}
              </span>
            )}
            <Stepper kind={c.kind} value={c.target} onChange={(target) => set(c.id, { target })} />
            <button
              type="button"
              className="icon-btn icon-btn-danger h-7 w-7 shrink-0"
              aria-label={m.common.remove}
              onClick={() => onChange(value.filter((x) => x.id !== c.id))}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </li>
        ))}
      </ul>
      {value.length < MAX_CRITERIA && (
        <div className="flex flex-col gap-1">
          <p className="meta">{m.chapterPlan.addCriterion}</p>
          <div className="flex flex-wrap gap-1.5">
            {addable.map((k) => (
              <button
                key={k}
                type="button"
                className="btn btn-ghost px-2.5 py-1 text-xs"
                onClick={() => onChange([...value, { id: newCriterionId(), kind: k, target: CRITERION_META[k].initial, ...(k === "free" ? { label: "", done: false } : {}) }])}
              >
                <Plus className="h-3 w-3" /> {m.chapterPlan.kindNames[k]}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Measured criteria with a tick for each one met. Free criteria can be ticked by hand. */
export function CriteriaView({ value, onToggleFree, busy }: { value: CriterionItem[]; onToggleFree?: (id: string, done: boolean) => void; busy?: boolean }) {
  const m = useT();
  return (
    <ul className="flex flex-col gap-1.5">
      {value.map((c) => {
        const met = Boolean(c.met ?? c.metOn);
        const meta = CRITERION_META[c.kind];
        const unit = m.chapterPlan.units[meta.unit] ?? "";
        const free = c.kind === "free" && onToggleFree;
        return (
          <li key={c.id} className="flex items-center gap-2.5 text-sm">
            <button
              type="button"
              disabled={!free || busy}
              onClick={free ? () => onToggleFree(c.id, !c.done) : undefined}
              aria-label={free ? m.chapterPlan.markDone : undefined}
              aria-pressed={free ? Boolean(c.done) : undefined}
              className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border ${met ? "border-accent bg-accent text-[var(--on-accent)]" : "border-line"} ${free ? "cursor-pointer" : "cursor-default"}`}
            >
              {met && <Check className="h-3 w-3" strokeWidth={3} />}
            </button>
            <span className={`min-w-0 flex-1 ${met ? "opacity-70" : ""}`}>{criterionText(m, c)}</span>
            {!meta.manual && c.value != null && (
              <span className="shrink-0 text-xs tabular-nums opacity-60">
                {met ? c.target : c.value}/{c.target}
                {unit}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
