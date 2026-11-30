"use client";

import { useState } from "react";
import { templateTitle, type ChapterAnswers, type ChapterTemplateKey } from "@habit-fire/core";
import { Pencil } from "lucide-react";
import { useToast } from "@/components/Toasts";
import { api, type ChapterData } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { CriteriaEditor, CriteriaView, criteriaBody, criteriaReady, type CriterionItem } from "./Criteria";

const QUESTIONS: (keyof ChapterAnswers)[] = ["selfNow", "want", "identity", "why"];

/** "Chapter 2 · Small steps" (or the user's own title for chapters they wrote). */
/** A prefilled chapter shows its name in the current language; one the user wrote keeps its own title. */
export function useChapterTitle() {
  const m = useT();
  return (ch: Pick<ChapterData, "title" | "templateKey">) => templateTitle(m, ch.templateKey) ?? ch.title;
}

export function useChapterHeading() {
  const m = useT();
  return (ch: Pick<ChapterData, "number" | "templateKey">) => {
    const tpl = ch.templateKey ? m.chapterPlan.templates[ch.templateKey as ChapterTemplateKey] : null;
    return tpl ? `${m.chapterPlan.chapterN(ch.number)} · ${tpl.title}` : m.chapterPlan.chapterN(ch.number);
  };
}

/**
 * The active chapter's plan: the template's prompt, the four setup answers,
 * criteria (measured, editable) and the look back when a criterion asks for one.
 */
export function ChapterPlanPanel({ chapter: ch, onChanged, showAnswers = true }: { chapter: ChapterData; onChanged: () => void; showAnswers?: boolean }) {
  const m = useT();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<CriterionItem[]>([]);
  const [reflection, setReflection] = useState(ch.reflection);
  const [busy, setBusy] = useState(false);
  const criteria = ch.criteria as CriterionItem[];
  const tpl = ch.templateKey ? m.chapterPlan.templates[ch.templateKey as ChapterTemplateKey] : null;
  // The identity already shows under the title; the other answers fold away.
  const answers = QUESTIONS.filter((q) => q !== "identity" && (ch[q] ?? "").trim());

  async function patch(body: Record<string, unknown>, done?: string) {
    setBusy(true);
    try {
      await api(`/api/chapters/${ch.id}`, { method: "PATCH", body });
      if (done) toast("info", done);
      onChanged();
      return true;
    } catch (err) {
      toast("error", (err as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (ch.goalKind !== "criteria") return null;
  return (
    <div className="flex flex-col gap-3">
      {tpl && <p className="border-l-2 border-line pl-3 text-xs opacity-70">{tpl.prompt}</p>}
      {showAnswers && answers.length > 0 && (
        <details className="text-xs">
          <summary className="meta cursor-pointer list-item select-none">{m.chapterPlan.setupTitle}</summary>
          <dl className="mt-2 grid gap-1.5">
            {answers.map((q) => (
              <div key={q} className="grid gap-0.5 sm:grid-cols-[11rem_1fr] sm:gap-2">
                <dt className="opacity-60">{m.chapterPlan.questions[q]}</dt>
                <dd>{ch[q]}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <p className="meta">{m.chapterPlan.criteriaTitle}</p>
          {!editing && !ch.progress.met && (
            <button
              type="button"
              className="btn btn-ghost px-2.5 py-1 text-xs"
              onClick={() => {
                setDraft(criteria.map((c) => ({ ...c })));
                setEditing(true);
              }}
            >
              <Pencil className="h-3 w-3" /> {m.chapterPlan.editCriteria}
            </button>
          )}
        </div>
        {editing ? (
          <>
            <CriteriaEditor value={draft} onChange={setDraft} />
            <div className="flex gap-2">
              <button
                type="button"
                className="btn btn-primary px-3 py-1.5 text-xs"
                disabled={busy || !criteriaReady(draft)}
                onClick={async () => {
                  if (await patch({ criteria: criteriaBody(draft) }, m.chapterPlan.saved)) setEditing(false);
                }}
              >
                {m.chapterPlan.doneEditing}
              </button>
              <button type="button" className="btn btn-ghost px-3 py-1.5 text-xs" onClick={() => setEditing(false)}>
                {m.common.cancel}
              </button>
            </div>
          </>
        ) : (
          <CriteriaView
            value={criteria}
            busy={busy}
            onToggleFree={(id, done) => void patch({ criteria: criteriaBody(criteria.map((c) => (c.id === id ? { ...c, done } : c))) })}
          />
        )}
        {ch.progress.met && <p className="text-xs text-accent">{m.chapterPlan.allMet}</p>}
      </div>
      {criteria.some((c) => c.kind === "reflection") && (
        <label className="flex flex-col gap-1 text-xs opacity-90">
          {m.chapterPlan.reflection}
          <textarea
            className="input min-h-16"
            placeholder={m.chapterPlan.reflectionPlaceholder}
            value={reflection}
            onChange={(e) => setReflection(e.target.value)}
            maxLength={2000}
            rows={3}
          />
          {reflection.trim() !== ch.reflection.trim() && (
            <button type="button" className="btn btn-ghost self-start px-3 py-1.5 text-xs" disabled={busy} onClick={() => void patch({ reflection }, m.chapterPlan.saved)}>
              {m.chapterPlan.saveReflection}
            </button>
          )}
        </label>
      )}
    </div>
  );
}
