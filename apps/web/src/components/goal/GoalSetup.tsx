"use client";

import { useState } from "react";
import { Check, Flag } from "lucide-react";
import { MAX_GOALS_PER_YEAR, parseNumber, ymdOf } from "@habit-fire/core";
import { DatePicker } from "@/components/ui/DatePicker";
import { Sheet } from "@/components/Sheet";
import { useI18n } from "@/lib/i18n";
import { NumberField, TextField } from "./shared";

export interface NewGoal {
  title: string;
  start: number;
  target: number;
  unit: string;
  targetDate: string;
}

/**
 * One modal with the four questions: the goal, the number today, the number to reach by the end of
 * the year, and what it is counted in. One save button; the planner opens once the first goal is saved.
 */
export function GoalSetup({ open, year, count, onSave, onClose }: { open: boolean; year: number; count: number; onSave: (goal: NewGoal) => void; onClose: () => void }) {
  const { m } = useI18n();
  const t = m.goal.setup;
  const [title, setTitle] = useState("");
  const [start, setStart] = useState("");
  const [target, setTarget] = useState("");
  const [unit, setUnit] = useState("");
  const [tried, setTried] = useState(false);
  /** "" = not touched: the end of the year. */
  const [date, setDate] = useState("");
  const yearStart = ymdOf(year, 0, 1);
  const yearEnd = ymdOf(year, 11, 31);
  const targetDate = date || yearEnd;

  const s = parseNumber(start);
  const e = parseNumber(target);
  const startErr = start.trim() !== "" && s === null ? t.notANumber : tried && s === null ? t.notANumber : null;
  const targetErr = target.trim() !== "" && e === null ? t.notANumber : tried && e === null ? t.notANumber : s !== null && e !== null && s === e ? t.sameNumbers : null;
  const ok = title.trim() !== "" && unit.trim() !== "" && s !== null && e !== null && s !== e;

  function save() {
    setTried(true);
    if (!ok) return;
    onSave({ title: title.trim(), start: s!, target: e!, unit: unit.trim(), targetDate });
    setDate("");
    setTitle("");
    setStart("");
    setTarget("");
    setUnit("");
    setTried(false);
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={
        <span className="flex items-center gap-2">
          <Flag className="h-4 w-4 text-accent" aria-hidden />
          {t.intro(year)}
        </span>
      }
      footer={
        <div className="flex items-center justify-between gap-3">
          <span className="meta">{t.goalNumber(count + 1, MAX_GOALS_PER_YEAR)}</span>
          <button type="button" className="btn btn-primary" onClick={save} disabled={tried && !ok}>
            <Check className="h-4 w-4" aria-hidden />
            {t.finish}
          </button>
        </div>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(ev) => {
          ev.preventDefault();
          save();
        }}
      >
        <TextField id="goal-title" label={t.fieldGoal} hint={t.qGoal} placeholder={t.qGoalPlaceholder} value={title} onChange={setTitle} autoFocus />
        <NumberField id="goal-start" label={t.fieldStart} placeholder={t.numberPlaceholder} value={start} onChange={setStart} error={startErr} />
        <NumberField id="goal-target" label={t.fieldTarget} placeholder={t.numberPlaceholder} value={target} onChange={setTarget} error={targetErr} />
        <div className="flex flex-col gap-1.5">
          <span className="text-xs text-zinc-400">{t.fieldDate}</span>
          <DatePicker label={t.fieldDate} value={targetDate} min={yearStart} max={yearEnd} onChange={setDate} />
          <span className="text-xs text-zinc-500">{t.dateHint}</span>
        </div>
        <div className="flex flex-col gap-2">
          <TextField id="goal-unit" label={t.fieldUnit} hint={t.qUnitHint} placeholder={t.qUnitPlaceholder} value={unit} onChange={setUnit} maxLength={16} />
          <div className="flex flex-wrap gap-2" role="group" aria-label={t.fieldUnit}>
            {t.unitExamples.map((u) => (
              <button key={u} type="button" onClick={() => setUnit(u)} className={`tap-chip rounded-full border px-3 py-1.5 text-sm ${unit === u ? "border-accent text-accent" : "border-line text-zinc-300"}`}>
                {u}
              </button>
            ))}
          </div>
        </div>
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </Sheet>
  );
}
