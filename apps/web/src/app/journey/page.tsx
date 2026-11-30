"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { stageName, type LoopStage } from "@habit-fire/core";
import { Check, Plus, Quote, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { TimerRing } from "@/components/focus/FocusDock";
import { LoopRing } from "@/components/loop/LoopRing";
import { KeepSpark, liteMilestone } from "@/components/lite/JourneyLoop";
import { useToast } from "@/components/Toasts";
import { useCelebrate } from "@/components/celebrate/CelebrationProvider";
import { api, type ChapterData, type JourneyData } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useDailyQuote } from "@/lib/quote";

/**
 * Journey, focus edition: the growth loop's seven stages (forward only, one lap per chapter), the
 * one chapter you are in (a name, a number of check-ins, an optional deadline), what has added up
 * so far, and the chapters behind you. No traits, rewards or reviews.
 */
export default function JourneyPage() {
  const [data, setData] = useState<JourneyData | null>(null);
  const [creating, setCreating] = useState(false);
  const toast = useToast();

  const load = useCallback(async () => {
    try {
      setData(await api<JourneyData>("/api/journey"));
    } catch (err) {
      toast("error", (err as Error).message);
    }
  }, [toast]);

  useEffect(() => {
    void load();
    // Today's "New chapter" button lands here with ?new=1.
    if (new URLSearchParams(window.location.search).has("new")) setCreating(true);
  }, [load]);

  if (!data) {
    return (
      <AppShell>
        <div className="skeleton h-72" />
        <div className="skeleton h-32" />
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <Loop data={data} onChanged={load} />
          {data.chapter ? (
            <Chapter chapter={data.chapter} onChanged={load} />
          ) : creating ? (
            <NewChapter
              onCancel={() => setCreating(false)}
              onCreated={() => {
                setCreating(false);
                void load();
              }}
            />
          ) : (
            <Empty onStart={() => setCreating(true)} />
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <AddedUp data={data} />
          {data.pastChapters.length > 0 && <Past chapters={data.pastChapters} />}
        </div>
      </div>
    </AppShell>
  );
}

function Chapter({ chapter: ch, onChanged }: { chapter: ChapterData; onChanged: () => void }) {
  const { m } = useI18n();
  const j = m.lite.journey;
  const toast = useToast();
  const celebrate = useCelebrate();
  const [busy, setBusy] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const pct = Math.round(ch.progress.ratio * 100);

  async function finish() {
    setBusy(true);
    try {
      await api(`/api/chapters/${ch.id}/complete`, { body: {} });
      celebrate({ kind: "chapter", title: ch.title, colors: ["#3d7bff"] });
      toast("achievement", j.finished);
      onChanged();
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function close() {
    if (!confirmClose) return setConfirmClose(true);
    setBusy(true);
    try {
      await api(`/api/chapters/${ch.id}`, { method: "DELETE" });
      toast("info", j.closed);
      onChanged();
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card flex items-center gap-4 p-4">
      <TimerRing size={96} stroke={8} progress={ch.progress.ratio} phase="focus">
        <span className="font-display text-xl font-bold tabular-nums text-zinc-50">{pct}%</span>
      </TimerRing>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-accent">
          {j.chapter} · {j.day(ch.daysIn)}
          {ch.daysLeft != null && <span className="text-zinc-500"> · {ch.daysLeft >= 0 ? j.left(ch.daysLeft) : j.over(-ch.daysLeft)}</span>}
        </span>
        <h2 className="truncate font-display text-lg font-bold leading-snug text-zinc-50">{ch.title}</h2>
        <span className="text-sm font-medium tabular-nums text-zinc-500">
          {ch.progress.value}/{ch.progress.target}
        </span>
        {ch.progress.met ? (
          <button type="button" className="btn btn-primary mt-1 self-start px-3 py-1.5 text-xs" disabled={busy} onClick={finish}>
            <Check className="h-4 w-4" /> {j.finish}
          </button>
        ) : (
          <button type="button" className="btn btn-ghost mt-1 self-start px-2.5 py-1 text-xs" disabled={busy} onClick={close} onBlur={() => setConfirmClose(false)}>
            {confirmClose ? j.confirmClose : j.closeEarly}
          </button>
        )}
      </div>
    </section>
  );
}

/**
 * The loop: seven stages round a ring, the current one named in the middle. Tap a stage to read
 * what it means. Below it, what unlocks the next stage, and the chapter's spark.
 */
function Loop({ data, onChanged }: { data: JourneyData; onChanged: () => void }) {
  const { m } = useI18n();
  const j = m.lite.journey;
  const quote = useDailyQuote(data.today);
  const stage = data.stage as LoopStage;
  const [selected, setSelected] = useState<LoopStage | null>(null);
  const shown = selected ?? stage;
  const next = data.comebackNow ? j.missed : liteMilestone(m, data.milestone);
  const spark = data.inspirations[0];
  return (
    <section className="card flex flex-col gap-3 px-4 pb-4 pt-2">
      <LoopRing stage={stage} missed={data.comebackNow} size={260} selected={selected} onSelect={(s) => setSelected(s === selected ? null : s)} />
      <div className="-mt-2 text-center">
        {shown !== stage && <p className="text-sm font-semibold text-zinc-100">{stageName(m, shown)}</p>}
        <p className="mt-0.5 text-sm text-zinc-500">{j.stageHint[shown]}</p>
        {shown === stage && next && <p className={`mt-2 text-xs font-medium ${data.comebackNow ? "text-accent" : "text-zinc-300"}`}>{next}</p>}
      </div>
      {stage === "inspiration" && (
        <div className="flex flex-col gap-2 border-t border-line pt-3">
          <p className="motto">{quote}</p>
          <KeepSpark quote={quote} onSaved={onChanged} own />
        </div>
      )}
      {spark && stage !== "inspiration" && (
        <p className="flex gap-2 border-t border-line pt-3 text-xs text-zinc-400" title={j.spark}>
          <Quote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
          <span>{spark.text}</span>
        </p>
      )}
    </section>
  );
}

function Empty({ onStart }: { onStart: () => void }) {
  const { m } = useI18n();
  return (
    <section className="card flex flex-col items-center gap-3 px-4 py-5 text-center">
      <p className="text-sm text-zinc-500">{m.lite.journey.empty}</p>
      <button type="button" className="btn btn-primary" onClick={onStart}>
        <Plus className="h-4 w-4" /> {m.lite.journey.newChapter}
      </button>
    </section>
  );
}

const TARGETS = [10, 20, 30, 50, 100];
const WEEKS = [0, 2, 4, 8];

function NewChapter({ onCancel, onCreated }: { onCancel: () => void; onCreated: () => void }) {
  const { m } = useI18n();
  const j = m.lite.journey;
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [target, setTarget] = useState(30);
  const [weeks, setWeeks] = useState(4);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const dueOn = weeks ? new Date(Date.now() + weeks * 7 * 86_400_000).toISOString().slice(0, 10) : null;
      await api("/api/chapters", { body: { title, focusTraits: [], goalKind: "completions", goalTarget: target, dueOn } });
      toast("info", j.started);
      onCreated();
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card flex flex-col gap-4 p-4">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold text-zinc-50">{j.newChapter}</h2>
        <button type="button" className="icon-btn h-8 w-8" onClick={onCancel} aria-label={m.common.close}>
          <X className="h-4 w-4" />
        </button>
      </div>
      <input className="input" placeholder={j.namePlaceholder} value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={120} autoFocus />
      <Choice label={j.goal} value={target} options={TARGETS.map((n) => ({ value: n, label: String(n) }))} onChange={setTarget} />
      <Choice label={j.deadline} value={weeks} options={WEEKS.map((n) => ({ value: n, label: n ? j.weeks(n) : j.noDeadline }))} onChange={setWeeks} />
      <button className="btn btn-primary self-start" disabled={busy || !title.trim()}>
        {j.start}
      </button>
    </form>
  );
}

function Choice({ label, value, options, onChange }: { label: string; value: number; options: { value: number; label: string }[]; onChange: (v: number) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="meta">{label}</span>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button key={o.value} type="button" role="radio" aria-checked={value === o.value} className="chip-soft px-3 tabular-nums" data-on={value === o.value} onClick={() => onChange(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function AddedUp({ data }: { data: JourneyData }) {
  const { m, fmt } = useI18n();
  const j = m.lite.journey;
  const p = data.persistence;
  const stats = [
    { label: j.activeDays, value: fmt.number(p.activeDays) },
    { label: j.bestStreak, value: fmt.number(p.longestStreak) },
    { label: j.comebacks, value: fmt.number(p.comebacks) },
  ];
  return (
    <section className="card flex flex-col gap-4 p-4">
      <dl className="grid grid-cols-3 gap-2 text-center">
        {stats.map((s) => (
          <div key={s.label}>
            <dd className="stat-value text-2xl">{s.value}</dd>
            <dt className="text-[11px] text-zinc-500">{s.label}</dt>
          </div>
        ))}
      </dl>
      <div className="flex h-12 items-end gap-1" role="img" aria-label={j.perWeek} title={j.perWeek}>
        {p.weeks.map((w) => (
          <span
            key={w.weekStart}
            className="flex-1 rounded-sm bg-accent"
            style={{ height: `${Math.max(8, (w.activeDays / 7) * 100)}%`, opacity: w.activeDays === 0 ? 0.15 : 0.35 + (w.activeDays / 7) * 0.65 }}
            title={`${fmt.dayMonth(w.weekStart)}: ${w.activeDays}`}
          />
        ))}
      </div>
    </section>
  );
}

function Past({ chapters }: { chapters: ChapterData[] }) {
  const { m, fmt } = useI18n();
  return (
    <section className="flex flex-col gap-2">
      <h2 className="eyebrow px-1">{m.lite.journey.past}</h2>
      <ul className="card divide-y divide-line">
        {chapters.map((c) => (
          <li key={c.id} className="flex items-center gap-3 px-4 py-3">
            <Check className="h-4 w-4 shrink-0 text-accent" />
            <span className="min-w-0 flex-1 truncate font-medium text-zinc-100">{c.title}</span>
            <span className="shrink-0 text-xs tabular-nums text-zinc-500">{c.completedOn ? fmt.dayMonth(c.completedOn) : `${c.daysIn}d`}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
