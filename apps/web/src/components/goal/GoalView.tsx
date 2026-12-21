"use client";

import { useEffect, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import {
  MAX_GOALS_PER_YEAR,
  currentValue,
  goalEndDate,
  goalMonthTargets,
  parseNumber,
  plannedOn,
  progressOf,
  remaining,
  tidy,
  todayLocal,
  ymdOf,
  type PlannerGoal,
} from "@habit-fire/core";
import { Sheet } from "@/components/Sheet";
import { DatePicker } from "@/components/ui/DatePicker";
import { Choice } from "./Choice";
import { useToast } from "@/components/Toasts";
import { useI18n } from "@/lib/i18n";
import { deleteImages } from "@/lib/goalImages";
import { newId, removeGoal, type PlannerData } from "@/lib/goalStore";
import { GoalChart } from "./GoalChart";
import { NumberField, TextField } from "./shared";

/** Start, target and where you are now; a box to log a real result with its date; the planned line against what was logged; one target for every month. */
export function GoalView({
  data,
  goals,
  goalId,
  onPick,
  update,
  onAdd,
}: {
  data: PlannerData;
  goals: PlannerGoal[];
  goalId: string;
  onPick: (id: string) => void;
  update: (f: (d: PlannerData) => PlannerData) => void;
  onAdd: () => void;
}) {
  const { m, fmt } = useI18n();
  const t = m.goal.goal;
  const toast = useToast();
  const today = todayLocal();
  const goal = goals.find((g) => g.id === goalId) ?? goals[0]!;
  const logs = data.logs.filter((l) => l.goalId === goal.id).sort((a, b) => b.date.localeCompare(a.date));
  const now = currentValue(goal, data.logs);
  const pct = Math.round(progressOf(goal, now) * 100);
  const year = goal.year;
  const asOf = today < ymdOf(year, 0, 1) ? ymdOf(year, 0, 1) : today > ymdOf(year, 11, 31) ? ymdOf(year, 11, 31) : today;
  const planNow = plannedOn(goal, asOf);
  const dir = goal.target >= goal.start ? 1 : -1;
  const diff = tidy((now - planNow) * dir);

  const [value, setValue] = useState("");
  const yearStart = ymdOf(year, 0, 1);
  const yearEnd = ymdOf(year, 11, 31);
  const [date, setDate] = useState(asOf);
  const [note, setNote] = useState("");
  const [bad, setBad] = useState(false);
  const [editing, setEditing] = useState(false);

  function log() {
    const n = parseNumber(value);
    if (n === null) return setBad(true);
    update((d) => ({ ...d, logs: [...d.logs, { id: newId(), goalId: goal.id, date, value: n, note: note.trim() }] }));
    setValue("");
    setNote("");
    setBad(false);
    toast("info", t.logSaved);
  }

  const targets = goalMonthTargets(goal);
  const endDate = goalEndDate(goal);
  const monthLogged = (mo: number) => {
    const end = ymdOf(year, mo, 31);
    const inMonth = data.logs.filter((l) => l.goalId === goal.id && l.date.startsWith(`${year}-${String(mo + 1).padStart(2, "0")}`) && l.date <= end).sort((a, b) => b.date.localeCompare(a.date));
    return inMonth[0]?.value;
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {goals.length > 1 ? (
          <div className="min-w-0 flex-1">
            <Choice value={goal.id} options={goals.map((g) => ({ value: g.id, label: g.title }))} onChange={onPick} ariaLabel={t.pick} perRow={2} />
          </div>
        ) : (
          <h2 className="font-display min-w-0 flex-1 truncate text-xl font-bold text-zinc-50">{goal.title}</h2>
        )}
        <div className="flex gap-2">
          <button type="button" className="btn btn-ghost" onClick={() => setEditing(true)}>
            <Pencil className="h-4 w-4" aria-hidden />
            {t.edit}
          </button>
          {goals.length < MAX_GOALS_PER_YEAR && (
            <button type="button" className="btn btn-ghost" onClick={onAdd}>
              <Plus className="h-4 w-4" aria-hidden />
              {t.add}
            </button>
          )}
        </div>
      </div>

      <section className="card grid grid-cols-3 gap-2 p-4 text-center sm:p-5" aria-label={goal.title}>
        {[
          { label: t.start, v: goal.start, tone: "text-zinc-50" },
          { label: t.now, v: now, tone: "text-accent" },
          { label: t.target, v: goal.target, tone: "text-zinc-50", note: m.goal.by(fmt.dayMonth(endDate)) },
        ].map((s) => (
          <div key={s.label} className="min-w-0">
            <p className={`stat-value truncate text-3xl sm:text-5xl ${s.tone}`}>{fmt.number(s.v)}</p>
            <p className="meta mt-1 justify-center">
              {s.label} · {goal.unit}
            </p>
            {"note" in s && s.note && <p className="meta justify-center">{s.note}</p>}
          </div>
        ))}
        <div className="col-span-3 mt-2 flex flex-col gap-1.5 text-left">
          <div className="meter meter-lg" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={m.goal.countdown.ofTarget(pct)}>
            <span className="meter-fill" style={{ width: `${pct}%` }} />
          </div>
          <p className="meta justify-between">
            <span>{m.goal.countdown.ofTarget(pct)}</span>
            <span>{remaining(goal, now) === 0 ? m.goal.countdown.reached : t.gap(fmt.number(remaining(goal, now)), goal.unit)}</span>
          </p>
          <p className="meta">{diff === 0 ? t.onTrack : diff > 0 ? t.ahead(fmt.number(Math.abs(diff)), goal.unit) : t.behind(fmt.number(Math.abs(diff)), goal.unit)}</p>
        </div>
      </section>

      <section className="card flex flex-col gap-3 p-4 sm:p-5">
        <h3 className="eyebrow">{t.logTitle}</h3>
        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <NumberField id="log-value" label={t.logValue(goal.unit)} value={value} onChange={(v) => { setValue(v); setBad(false); }} error={bad ? m.goal.setup.notANumber : null} onEnter={log} placeholder={fmt.number(now)} />
          <div className="flex flex-col gap-1.5">
            <span className="text-xs text-zinc-400">{t.logDate}</span>
            <DatePicker label={t.logDate} value={date} min={yearStart} max={yearEnd} today={asOf} onChange={setDate} align="right" />
          </div>
        </div>
        <TextField id="log-note" label={t.logNote} placeholder={t.logNotePlaceholder} value={note} onChange={setNote} onEnter={log} maxLength={120} />
        <button type="button" className="btn btn-primary self-start" onClick={log} disabled={!value.trim() || !date}>
          {t.logSave}
        </button>
      </section>

      <section className="card flex flex-col gap-3 p-4 sm:p-5">
        <h3 className="eyebrow">{t.chart}</h3>
        <GoalChart goal={goal} logs={data.logs} />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card flex flex-col gap-2 p-4 sm:p-5">
          <h3 className="eyebrow">{t.months}</h3>
          <ul className="grid grid-cols-[auto_1fr_1fr] items-center gap-x-4 gap-y-1.5 text-sm">
            <li className="contents text-xs text-zinc-500">
              <span />
              <span className="text-right">{t.monthTarget}</span>
              <span className="text-right">{t.monthLogged}</span>
            </li>
            {targets.map((target, mo) => {
              const got = monthLogged(mo);
              const met = got !== undefined && (goal.target >= goal.start ? got >= target : got <= target);
              return (
                <li key={mo} className="contents tabular-nums">
                  <span className="capitalize text-zinc-400">{fmt.month(ymdOf(year, mo, 1))}</span>
                  <span className="text-right font-semibold text-zinc-100">{fmt.number(target)}</span>
                  <span className={`text-right ${got === undefined ? "text-zinc-600" : met ? "font-semibold text-accent" : "text-zinc-300"}`}>{got === undefined ? "—" : fmt.number(got)}</span>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="card flex flex-col gap-1 p-2 sm:p-3">
          <h3 className="eyebrow px-2 pt-1">{t.logs}</h3>
          {logs.length === 0 ? (
            <p className="meta px-2 py-3">{t.noLogs}</p>
          ) : (
            <ul className="divide-y divide-line">
              {logs.map((l) => (
                <li key={l.id} className="flex items-center gap-3 px-2 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold tabular-nums text-zinc-100">
                      {fmt.number(l.value)} {goal.unit}
                    </span>
                    <span className="meta block truncate">
                      {fmt.longDate(l.date)}
                      {l.note && ` · ${l.note}`}
                    </span>
                  </span>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={`${m.common.delete}: ${fmt.longDate(l.date)}`}
                    onClick={() => {
                      update((d) => ({ ...d, logs: d.logs.filter((x) => x.id !== l.id) }));
                      toast("info", t.logDeleted);
                    }}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <EditGoalSheet
        goal={editing ? goal : null}
        onClose={() => setEditing(false)}
        onSave={(next) => {
          update((d) => ({ ...d, goals: d.goals.map((g) => (g.id === next.id ? next : g)) }));
          setEditing(false);
        }}
        onDelete={() => {
          let ids: string[] = [];
          update((d) => {
            const r = removeGoal(d, goal.id);
            ids = r.imageIds;
            return r.data;
          });
          void deleteImages(ids).catch(() => {});
          setEditing(false);
          toast("info", t.deleted);
        }}
      />
    </div>
  );
}

function EditGoalSheet({ goal, onSave, onDelete, onClose }: { goal: PlannerGoal | null; onSave: (g: PlannerGoal) => void; onDelete: () => void; onClose: () => void }) {
  const { m } = useI18n();
  const t = m.goal.goal;
  const [title, setTitle] = useState("");
  const [unit, setUnit] = useState("");
  const [start, setStart] = useState("");
  const [target, setTarget] = useState("");
  const [date, setDate] = useState("");
  const [sure, setSure] = useState(false);
  useEffect(() => {
    if (!goal) return;
    setTitle(goal.title);
    setUnit(goal.unit);
    setStart(String(goal.start));
    setTarget(String(goal.target));
    setDate(goalEndDate(goal));
    setSure(false);
  }, [goal]);
  const s = parseNumber(start);
  const e = parseNumber(target);
  const ok = !!goal && title.trim() !== "" && unit.trim() !== "" && s !== null && e !== null && s !== e;
  return (
    <Sheet
      open={goal !== null}
      onClose={onClose}
      title={t.editTitle}
      footer={
        <div className="flex items-center justify-between gap-2">
          <button type="button" className="btn btn-ghost text-red-300" onClick={() => (sure ? onDelete() : setSure(true))}>
            <Trash2 className="h-4 w-4" aria-hidden />
            {sure ? t.deleteAgain : t.delete}
          </button>
          <button type="button" className="btn btn-primary" disabled={!ok} onClick={() => goal && ok && onSave({ ...goal, title: title.trim(), unit: unit.trim(), start: s!, target: e!, targetDate: date })}>
            {t.save}
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <TextField id="edit-title" label={t.title} value={title} onChange={setTitle} />
        <div className="flex flex-col gap-1.5">
          <span className="text-xs text-zinc-400">{m.goal.setup.fieldDate}</span>
          <DatePicker label={m.goal.setup.fieldDate} value={date || (goal ? goalEndDate(goal) : "")} min={goal ? ymdOf(goal.year, 0, 1) : undefined} max={goal ? ymdOf(goal.year, 11, 31) : undefined} onChange={setDate} />
        </div>
        <TextField id="edit-unit" label={t.unit} value={unit} onChange={setUnit} maxLength={16} />
        <div className="grid grid-cols-2 gap-3">
          <NumberField id="edit-start" label={t.start} value={start} onChange={setStart} error={start !== "" && s === null ? m.goal.setup.notANumber : null} />
          <NumberField id="edit-target" label={t.target} value={target} onChange={setTarget} error={target !== "" && e === null ? m.goal.setup.notANumber : s !== null && s === e ? m.goal.setup.sameNumbers : null} />
        </div>
      </div>
    </Sheet>
  );
}
