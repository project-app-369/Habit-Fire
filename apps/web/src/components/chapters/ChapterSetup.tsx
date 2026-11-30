"use client";

import { useState, type FormEvent } from "react";
import { chapterTemplate, type ChapterAnswers, type ChapterTemplateKey } from "@habit-fire/core";
import { X } from "lucide-react";
import { Segmented } from "@/components/ui/Segmented";
import { WheelPicker, numberOptions, numberRange } from "@/components/ui/WheelPicker";
import { useToast } from "@/components/Toasts";
import { api, type JourneyData } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { CriteriaEditor, criteriaBody, criteriaReady, fromTemplate, type CriterionItem } from "./Criteria";

const QUESTIONS: (keyof ChapterAnswers)[] = ["selfNow", "want", "identity", "why"];

/**
 * Starts the next chapter. Chapters 1-5 come prefilled (title, length, criteria;
 * all editable) or the user writes their own; from chapter 6 the user always
 * writes it. The four setup answers start from the last chapter's.
 */
export function ChapterSetup({ plan, onCancel, onCreated }: { plan: JourneyData["plan"]; onCancel: () => void; onCreated: () => void }) {
  const m = useT();
  const toast = useToast();
  const template = plan.template ? chapterTemplate(plan.template.key) : null;
  const [mode, setMode] = useState<"template" | "own">(template ? "template" : "own");
  const prev = plan.previousAnswers;
  const [answers, setAnswers] = useState<ChapterAnswers>({ selfNow: prev?.selfNow ?? "", want: prev?.want ?? "", identity: prev?.identity ?? "", why: prev?.why ?? "" });
  const [title, setTitle] = useState("");
  const [lengthDays, setLengthDays] = useState(template?.lengthDays ?? 21);
  const [criteria, setCriteria] = useState<CriterionItem[]>(template ? fromTemplate(template.criteria) : []);
  const [busy, setBusy] = useState(false);
  const own = mode === "own";
  const tpl = template ? m.chapterPlan.templates[template.key as ChapterTemplateKey] : null;

  function switchMode(next: "template" | "own") {
    setMode(next);
    if (next === "template" && template) {
      setLengthDays(template.lengthDays);
      setCriteria(fromTemplate(template.criteria));
    } else {
      setCriteria([]);
    }
  }

  const ready = criteriaReady(criteria) && (!own || (title.trim() && answers.identity.trim()));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    try {
      await api("/api/chapters", {
        body: {
          title: own ? title.trim() : tpl!.title,
          ...answers,
          focusTraits: [],
          goalKind: "criteria",
          goalTrait: null,
          goalTarget: criteria.length,
          templateKey: own ? null : template!.key,
          lengthDays,
          criteria: criteriaBody(criteria),
        },
      });
      toast("info", m.journey.chapterStarted);
      onCreated();
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const questions = own ? QUESTIONS.filter((q) => q !== "identity") : QUESTIONS;
  return (
    <form onSubmit={submit} className="card flex flex-col gap-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="eyebrow">{m.chapterPlan.chapterN(plan.nextNumber)}</h2>
        <button type="button" onClick={onCancel} aria-label={m.common.close}>
          <X className="h-4 w-4 opacity-60" />
        </button>
      </div>
      {template ? (
        <Segmented
          ariaLabel={m.chapterPlan.chapterN(plan.nextNumber)}
          value={mode}
          options={[
            { value: "template", label: m.chapterPlan.prefilled },
            { value: "own", label: m.chapterPlan.writeOwn },
          ]}
          onChange={switchMode}
        />
      ) : (
        <p className="text-xs opacity-70">{m.chapterPlan.ownRequired}</p>
      )}

      {!own && tpl && template && (
        <div className="flex flex-col gap-1">
          <p className="font-display text-lg font-semibold">{tpl.title}</p>
          <p className="text-sm opacity-80">{tpl.blurb}</p>
          <p className="border-l-2 border-line pl-3 text-xs opacity-70">{tpl.prompt}</p>
          <p className="meta">{m.chapterPlan.inspiredBy(template.inspiredBy.join(", "))}</p>
        </div>
      )}
      {own && (
        <>
          <input className="input" placeholder={m.journey.namePlaceholder} value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={120} />
          <label className="flex flex-col gap-1 text-xs opacity-80">
            {m.chapterPlan.definition}
            <textarea
              className="input min-h-14"
              placeholder={m.chapterPlan.definitionHint}
              value={answers.identity}
              onChange={(e) => setAnswers({ ...answers, identity: e.target.value })}
              maxLength={240}
              rows={2}
              required
            />
          </label>
        </>
      )}

      <div className="flex flex-col gap-2">
        <p className="meta">{m.chapterPlan.setupTitle}</p>
        {questions.map((q) => (
          <label key={q} className="flex flex-col gap-1 text-xs opacity-80">
            {m.chapterPlan.questions[q]}
            <textarea
              className="input min-h-12"
              placeholder={m.chapterPlan.placeholders[q]}
              value={answers[q]}
              onChange={(e) => setAnswers({ ...answers, [q]: e.target.value })}
              maxLength={q === "identity" ? 240 : 400}
              rows={2}
            />
          </label>
        ))}
        <p className="text-[11px] opacity-60">{m.chapterPlan.setupHint}</p>
      </div>

      <WheelPicker
        label={m.chapterPlan.length}
        orientation="horizontal"
        value={lengthDays}
        options={numberOptions(numberRange(3, 120, 1, [lengthDays]))}
        unit={m.chapterPlan.units.days?.trim() || "d"}
        onChange={setLengthDays}
      />

      <div className="flex flex-col gap-1.5">
        <p className="meta">{m.chapterPlan.criteriaTitle}</p>
        <CriteriaEditor value={criteria} onChange={setCriteria} />
      </div>

      <button className="btn btn-primary self-start" disabled={busy || !ready}>
        {m.journey.startChapterBtn}
      </button>
      {template && <p className="text-[11px] opacity-60">{m.chapterPlan.planNote}</p>}
    </form>
  );
}
