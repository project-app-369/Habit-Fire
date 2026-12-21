"use client";

import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { diffDays, type PlannerGoal, type PlannerPlan } from "@habit-fire/core";
import { Sheet } from "@/components/Sheet";
import { DatePicker } from "@/components/ui/DatePicker";
import { Choice } from "./Choice";
import { useI18n } from "@/lib/i18n";
import { TextField } from "./shared";

export type PlanDraft = Omit<PlannerPlan, "id"> & { id: string | null };

/** Add or edit one plan: its name, whether it is goal work (accent) or other (grey), and its first and last day. */
export function PlanSheet({
  draft,
  goals,
  onSave,
  onDelete,
  onClose,
}: {
  draft: PlanDraft | null;
  goals: PlannerGoal[];
  onSave: (plan: PlanDraft) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}) {
  const { m } = useI18n();
  const t = m.goal.plan;
  const [plan, setPlan] = useState<PlanDraft | null>(draft);
  const [sure, setSure] = useState(false);
  useEffect(() => {
    setPlan(draft);
    setSure(false);
  }, [draft]);

  const p = plan ?? draft;
  const days = p ? diffDays(p.start, p.end) + 1 : 0;
  const options = [...goals.map((g) => ({ value: g.id, label: g.title })), { value: "", label: t.other }];

  return (
    <Sheet
      open={draft !== null}
      onClose={onClose}
      title={draft?.id ? t.editTitle : t.newTitle}
      footer={
        <div className="flex items-center justify-between gap-2">
          {p?.id ? (
            <button
              type="button"
              className="btn btn-ghost text-red-300"
              onClick={() => {
                if (!sure) return setSure(true);
                onDelete(p.id!);
              }}
            >
              <Trash2 className="h-4 w-4" aria-hidden />
              {sure ? t.deleteAgain : t.delete}
            </button>
          ) : (
            <span />
          )}
          <button type="button" className="btn btn-primary" onClick={() => p && onSave({ ...p, title: p.title.trim() })}>
            {t.save}
          </button>
        </div>
      }
    >
      {p && (
        <div className="flex flex-col gap-4">
          <TextField id="plan-title" label={t.name} placeholder={t.namePlaceholder} value={p.title} onChange={(v) => setPlan({ ...p, title: v })} autoFocus={!p.id} maxLength={60} />
          <Choice
            label={t.counts}
            value={p.goalId ?? ""}
            options={options}
            perRow={2}
            onChange={(v) => setPlan({ ...p, goalId: v === "" ? null : v })}
          />
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <span className="text-xs text-zinc-400">{t.from}</span>
              <DatePicker label={t.from} value={p.start} onChange={(d) => setPlan({ ...p, start: d, end: p.end < d ? d : p.end })} />
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-xs text-zinc-400">{t.to}</span>
              <DatePicker label={t.to} value={p.end} align="right" onChange={(d) => setPlan({ ...p, start: p.start > d ? d : p.start, end: d })} />
            </div>
          </div>
          <p className="meta">{t.days(days)}</p>
        </div>
      )}
    </Sheet>
  );
}
