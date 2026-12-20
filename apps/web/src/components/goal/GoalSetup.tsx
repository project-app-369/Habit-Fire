"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, Check, Flag } from "lucide-react";
import { MAX_GOALS_PER_YEAR, parseNumber } from "@habit-fire/core";
import { useI18n } from "@/lib/i18n";
import { NumberField, TextField } from "./shared";

type Step = 0 | 1 | 2 | 3;

/**
 * Four questions, one at a time: the goal, the number today, the number to reach by the end of
 * the year, and what it is counted in. Saves one goal; the planner opens when the first is saved.
 */
export function GoalSetup({
  year,
  count,
  onSave,
  onCancel,
}: {
  year: number;
  /** Goals this year already has. */
  count: number;
  onSave: (goal: { title: string; start: number; target: number; unit: string }) => void;
  onCancel?: () => void;
}) {
  const { m } = useI18n();
  const t = m.goal.setup;
  const [step, setStep] = useState<Step>(0);
  const [title, setTitle] = useState("");
  const [start, setStart] = useState("");
  const [target, setTarget] = useState("");
  const [unit, setUnit] = useState("");
  const [error, setError] = useState<string | null>(null);

  const go = (to: Step) => {
    setError(null);
    setStep(to);
  };

  function next() {
    if (step === 0) {
      if (!title.trim()) return;
      go(1);
    } else if (step === 1) {
      if (parseNumber(start) === null) return setError(t.notANumber);
      go(2);
    } else if (step === 2) {
      const n = parseNumber(target);
      if (n === null) return setError(t.notANumber);
      if (n === parseNumber(start)) return setError(t.sameNumbers);
      go(3);
    } else {
      const s = parseNumber(start);
      const e = parseNumber(target);
      if (!unit.trim() || s === null || e === null) return;
      onSave({ title: title.trim(), start: s, target: e, unit: unit.trim() });
    }
  }

  const questions = [
    { q: t.qGoal, hint: t.qGoalHint },
    { q: t.qStart, hint: t.qStartHint },
    { q: t.qTarget, hint: t.qTargetHint },
    { q: t.qUnit, hint: t.qUnitHint },
  ] as const;
  const { q, hint } = questions[step];
  const valid = step === 0 ? title.trim().length > 0 : step === 1 ? start.trim().length > 0 : step === 2 ? target.trim().length > 0 : unit.trim().length > 0;

  return (
    <section className="card mx-auto flex w-full max-w-xl flex-col gap-5 p-5 sm:p-7" aria-live="polite">
      <header className="flex flex-col gap-1.5">
        <p className="eyebrow">
          <Flag className="h-3.5 w-3.5" aria-hidden />
          {t.intro(year)}
        </p>
        <p className="meta">
          {t.goalNumber(count + 1, MAX_GOALS_PER_YEAR)} · {t.step(step + 1, 4)}
        </p>
        <div className="meter mt-1" role="progressbar" aria-valuemin={1} aria-valuemax={4} aria-valuenow={step + 1} aria-label={t.step(step + 1, 4)}>
          <span className="meter-fill" style={{ width: `${((step + 1) / 4) * 100}%` }} />
        </div>
      </header>

      <h2 className="font-display text-2xl font-bold leading-snug text-zinc-50 sm:text-3xl">{q}</h2>

      <div key={step} className="animate-fade flex flex-col gap-3">
        {step === 0 && <TextField id="goal-title" label={<span className="sr-only">{t.qGoal}</span>} hint={hint} placeholder={t.qGoalPlaceholder} value={title} onChange={setTitle} autoFocus onEnter={next} />}
        {step === 1 && (
          <NumberField id="goal-start" label={<span className="sr-only">{t.qStart}</span>} hint={hint} placeholder={t.numberPlaceholder} value={start} onChange={(v) => { setStart(v); setError(null); }} error={error} autoFocus onEnter={next} />
        )}
        {step === 2 && (
          <NumberField id="goal-target" label={<span className="sr-only">{t.qTarget}</span>} hint={hint} placeholder={t.numberPlaceholder} value={target} onChange={(v) => { setTarget(v); setError(null); }} error={error} autoFocus onEnter={next} />
        )}
        {step === 3 && (
          <>
            <TextField id="goal-unit" label={<span className="sr-only">{t.qUnit}</span>} hint={hint} placeholder={t.qUnitPlaceholder} value={unit} onChange={setUnit} autoFocus onEnter={next} maxLength={16} />
            <div className="flex flex-wrap gap-2" role="group" aria-label={t.qUnit}>
              {t.unitExamples.map((u) => (
                <button key={u} type="button" onClick={() => setUnit(u)} className={`tap-chip ${unit === u ? "border-accent text-accent" : ""} rounded-full border border-line px-3 py-1.5 text-sm text-zinc-300`}>
                  {u}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      <footer className="flex items-center justify-between gap-3">
        {step > 0 ? (
          <button type="button" className="btn btn-ghost" onClick={() => go((step - 1) as Step)}>
            <ArrowLeft className="h-4 w-4" aria-hidden />
            {t.back}
          </button>
        ) : onCancel ? (
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            {t.cancel}
          </button>
        ) : (
          <span />
        )}
        <button type="button" className="btn btn-primary" onClick={next} disabled={!valid}>
          {step === 3 ? (
            <>
              <Check className="h-4 w-4" aria-hidden />
              {t.finish}
            </>
          ) : (
            <>
              {t.next}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </>
          )}
        </button>
      </footer>
    </section>
  );
}
