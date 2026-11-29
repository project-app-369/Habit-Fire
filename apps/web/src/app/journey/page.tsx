"use client";

import { Suspense, useCallback, useEffect, useState, type CSSProperties, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { LOOP_STAGES, TIERS, getTrait, type ChapterGoalKind, type LoopStage, type TraitKey } from "@habit-fire/core";
import { BookOpen, Image as ImageIcon, Plus, Quote, RotateCcw, Trash2, User, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Segmented } from "@/components/ui/Segmented";
import { WheelPicker, numberOptions, numberRange } from "@/components/ui/WheelPicker";
import { TraitChips, TraitPicker } from "@/components/traits/TraitPicker";
import { TraitIcon } from "@/components/art/TraitIcon";
import { CoinIcon } from "@/components/art/Coin";
import { LoopRing } from "@/components/loop/LoopRing";
import { useToast } from "@/components/Toasts";
import { useCelebrate } from "@/components/celebrate/CelebrationProvider";
import { refreshAppearance } from "@/components/Appearance";
import { api, type ChapterCompleteResult, type ChapterData, type InspirationData, type JourneyData } from "@/lib/api";

const STAGE_HELP: Record<LoopStage, string> = {
  inspiration: "Collect what moves you on the wall below. One item shows on Today each day.",
  aspiration: "A chapter names who you are becoming, up to three traits and one goal you can measure.",
  motivation: "Today shows why you started and one small next step, chosen from your focus traits.",
  discipline: "Do today's habits, tasks and focus sessions. Calm, one at a time.",
  resilience: "After a missed beat, Today offers the minimum version or a planned return. Coming back counts.",
  persistence: "Streaks, active days and every comeback add up below.",
  acceleration: "When a habit has been steady for three weeks, Today suggests a slightly bigger challenge.",
  achievement: "Reach the goal, write a short review, and the next chapter starts from Inspiration.",
};

export default function JourneyPage() {
  return (
    <Suspense fallback={<AppShell><div className="skeleton h-72" /></AppShell>}>
      <Journey />
    </Suspense>
  );
}

function Journey() {
  const [data, setData] = useState<JourneyData | null>(null);
  const [selected, setSelected] = useState<LoopStage | null>(null);
  const params = useSearchParams();
  const [creating, setCreating] = useState(params.get("new") === "chapter");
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
  }, [load]);

  const loaded = data !== null;
  useEffect(() => {
    if (loaded && params.get("add") === "inspiration") document.getElementById("inspiration")?.scrollIntoView({ behavior: "smooth" });
  }, [params, loaded]);

  if (!data) {
    return (
      <AppShell>
        <div className="skeleton h-72" />
        <div className="skeleton h-40" />
      </AppShell>
    );
  }

  const stage = data.stage as LoopStage;
  const shown = selected ?? stage;
  const shownDef = LOOP_STAGES.find((s) => s.key === shown)!;

  return (
    <AppShell>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start">
        <div className="flex flex-col gap-4 lg:sticky lg:top-4">
          <section className="card flex flex-col gap-3 p-4">
            <h2 className="eyebrow">Growth loop</h2>
            <LoopRing stage={stage} selected={selected} onSelect={(s) => setSelected(s === selected ? null : s)} />
            <div className="rounded-lg border border-line p-3">
              <p className="text-sm font-medium text-zinc-100">
                {shownDef.name}
                {shown === stage && <span className="ml-2 text-xs font-normal text-accent">You are here</span>}
              </p>
              <p className="mt-1 text-xs text-zinc-400">{STAGE_HELP[shown]}</p>
            </div>
            <p className="text-[11px] text-zinc-500">The loop goes round once per chapter. A missed beat anywhere returns to Resilience, never to the start.</p>
          </section>
          <Persistence data={data} />
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          {data.chapter ? (
            <ActiveChapter chapter={data.chapter} onChanged={load} />
          ) : creating ? (
            <ChapterForm data={data} onCancel={() => setCreating(false)} onCreated={() => { setCreating(false); void load(); }} />
          ) : (
            <section className="card flex flex-col items-start gap-2 p-4">
              <h2 className="eyebrow">
                <BookOpen className="h-3.5 w-3.5" /> {data.pastChapters.length > 0 ? "Next chapter" : "Your first chapter"}
              </h2>
              <p className="font-medium text-zinc-100">Who are you becoming next?</p>
              <p className="text-xs text-zinc-400">
                {data.pastChapters.length > 0
                  ? `You carried over: "${data.pastChapters[0]!.review?.carryOver || "keep going"}". Look at your wall for the next spark.`
                  : "Name the person you want to be, pick up to three traits and one goal. Daily work then counts toward it."}
              </p>
              <button className="btn btn-primary mt-1" onClick={() => setCreating(true)}>
                <Plus className="h-4 w-4" /> Start a chapter
              </button>
            </section>
          )}
          <InspirationWall items={data.inspirations} openForm={params.get("add") === "inspiration"} onChanged={load} />
          {data.pastChapters.length > 0 && <PastChapters chapters={data.pastChapters} />}
        </div>
      </div>
    </AppShell>
  );
}

// ---------------------------------------------------------------- chapter

function ActiveChapter({ chapter: ch, onChanged }: { chapter: ChapterData; onChanged: () => void }) {
  const toast = useToast();
  const celebrate = useCelebrate();
  const [review, setReview] = useState({ wentWell: "", hard: "", carryOver: "" });
  const [busy, setBusy] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const color = ch.focusTraits[0] ? getTrait(ch.focusTraits[0])?.color : undefined;

  async function complete(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api<ChapterCompleteResult>(`/api/chapters/${ch.id}/complete`, { body: review });
      celebrate({ kind: "chapter", title: ch.title, colors: ch.focusTraits.map((t) => getTrait(t)?.color).filter((c): c is string => Boolean(c)) });
      toast("achievement", `Chapter complete: +${res.coins} coins`);
      for (const b of res.badgesUnlocked) toast("achievement", `Badge earned: ${b.name}`);
      refreshAppearance();
      onChanged();
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function close() {
    if (!confirmClose) {
      setConfirmClose(true);
      return;
    }
    setBusy(true);
    try {
      await api(`/api/chapters/${ch.id}`, { method: "DELETE" });
      toast("info", "Chapter closed. Start a new one when you are ready.");
      onChanged();
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={`card flex flex-col gap-3 p-4 ${ch.progress.met ? "card-active" : ""}`} style={color ? ({ "--meter-color": color } as CSSProperties) : undefined}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="eyebrow">
            <BookOpen className="h-3.5 w-3.5" /> Current chapter · day {ch.daysIn}
          </h2>
          <p className="mt-1 font-display text-xl font-semibold text-zinc-100">{ch.title}</p>
          {ch.identity && <p className="text-sm text-zinc-300">I am becoming {ch.identity}.</p>}
        </div>
        <TraitChips traits={ch.focusTraits} showNames size={13} />
      </div>
      {ch.why && <p className="border-l-2 border-line pl-3 text-xs text-zinc-400">{ch.why}</p>}
      <div>
        <div className="flex items-baseline justify-between text-xs">
          <span className="font-medium text-zinc-200">Goal: {ch.goalLabel}</span>
          <span className="tabular-nums text-zinc-500">
            {ch.progress.value}/{ch.progress.target}
            {ch.daysLeft != null && ` · ${ch.daysLeft >= 0 ? `${ch.daysLeft} days left` : `${-ch.daysLeft} days over`}`}
          </span>
        </div>
        <div className="meter meter-lg mt-1.5">
          <div className="bar-fill meter-fill" style={{ width: `${Math.round(ch.progress.ratio * 100)}%` }} />
        </div>
      </div>

      {ch.progress.met ? (
        <form onSubmit={complete} className="flex flex-col gap-2 border-t border-line pt-3">
          <p className="font-medium text-zinc-100">Goal reached. Close the chapter with a short review.</p>
          <ReviewField label="What went well?" value={review.wentWell} onChange={(wentWell) => setReview({ ...review, wentWell })} />
          <ReviewField label="What was hard?" value={review.hard} onChange={(hard) => setReview({ ...review, hard })} />
          <ReviewField label="What carries into the next chapter?" value={review.carryOver} onChange={(carryOver) => setReview({ ...review, carryOver })} />
          <button className="btn btn-primary self-start" disabled={busy}>
            Complete chapter · <CoinIcon size={14} /> 150
          </button>
        </form>
      ) : (
        <div className="flex justify-end">
          <button type="button" className="btn btn-ghost px-3 py-1.5 text-xs" disabled={busy} onClick={close} onBlur={() => setConfirmClose(false)}>
            {confirmClose ? "Tap again to close without reward" : "Close early"}
          </button>
        </div>
      )}
    </section>
  );
}

function ReviewField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex flex-col gap-1 text-xs text-zinc-400">
      {label}
      <textarea className="input min-h-16" value={value} onChange={(e) => onChange(e.target.value)} maxLength={1000} rows={2} />
    </label>
  );
}

const GOAL_KINDS: { value: ChapterGoalKind; label: string }[] = [
  { value: "trait_level", label: "Trait level" },
  { value: "trait_tier", label: "Evolution" },
  { value: "completions", label: "Completions" },
];
const DEADLINES = [
  { value: 0, label: "None" },
  { value: 4, label: "4 wks" },
  { value: 8, label: "8 wks" },
  { value: 12, label: "12 wks" },
];

function ChapterForm({ data, onCancel, onCreated }: { data: JourneyData; onCancel: () => void; onCreated: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState({
    title: "",
    identity: "",
    why: "",
    focusTraits: [] as TraitKey[],
    goalKind: "completions" as ChapterGoalKind,
    goalTrait: null as TraitKey | null,
    goalTarget: 30,
    weeks: 8,
  });
  const [busy, setBusy] = useState(false);
  const goalTrait = form.goalTrait && form.focusTraits.includes(form.goalTrait) ? form.goalTrait : (form.focusTraits[0] ?? null);
  const now = goalTrait ? data.traitLevels[goalTrait] : null;

  function setKind(goalKind: ChapterGoalKind) {
    const base = goalTrait ? data.traitLevels[goalTrait] : { level: 1, tier: 0 };
    const goalTarget = goalKind === "trait_level" ? base.level + 3 : goalKind === "trait_tier" ? Math.min(5, base.tier + 1) : 30;
    setForm({ ...form, goalKind, goalTarget });
  }

  const targetOptions =
    form.goalKind === "trait_level"
      ? numberOptions(numberRange(Math.max(2, (now?.level ?? 1) + 1), 40, 1, [form.goalTarget]))
      : form.goalKind === "trait_tier"
        ? TIERS.filter((t) => t.index > (now?.tier ?? 0)).map((t) => ({ value: t.index, label: t.name }))
        : numberOptions(numberRange(5, 300, 5, [form.goalTarget]));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (form.focusTraits.length === 0) return toast("error", "Pick at least one focus trait");
    setBusy(true);
    try {
      const dueOn = form.weeks ? new Date(Date.now() + form.weeks * 7 * 86_400_000).toISOString().slice(0, 10) : null;
      await api("/api/chapters", {
        body: {
          title: form.title,
          identity: form.identity,
          why: form.why,
          focusTraits: form.focusTraits,
          goalKind: form.goalKind,
          goalTrait: form.goalKind === "completions" ? null : goalTrait,
          goalTarget: form.goalTarget,
          dueOn,
        },
      });
      toast("info", "Chapter started. Today will keep it in view.");
      onCreated();
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const validTarget = targetOptions.some((o) => o.value === form.goalTarget);
  return (
    <form onSubmit={submit} className="card flex flex-col gap-3 p-4">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">New chapter</h2>
        <button type="button" onClick={onCancel} aria-label="Close">
          <X className="h-4 w-4 text-zinc-400" />
        </button>
      </div>
      <input className="input" placeholder="Chapter name, e.g. Steady deep worker" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required maxLength={120} />
      <label className="flex flex-col gap-1 text-xs text-zinc-400">
        I am becoming…
        <input className="input" placeholder="someone who protects two focused hours a day" value={form.identity} onChange={(e) => setForm({ ...form, identity: e.target.value })} maxLength={240} />
      </label>
      <label className="flex flex-col gap-1 text-xs text-zinc-400">
        Why it matters (shown again on hard days)
        <textarea className="input min-h-16" value={form.why} onChange={(e) => setForm({ ...form, why: e.target.value })} maxLength={400} rows={2} />
      </label>
      <TraitPicker label="Focus traits" hint={false} value={form.focusTraits} onChange={(focusTraits) => setForm({ ...form, focusTraits })} />
      <Segmented label="Goal" value={form.goalKind} options={GOAL_KINDS} onChange={setKind} />
      {form.goalKind !== "completions" && form.focusTraits.length > 1 && (
        <Segmented
          label="For trait"
          value={goalTrait ?? form.focusTraits[0]!}
          options={form.focusTraits.map((t) => ({ value: t, label: getTrait(t)!.short }))}
          onChange={(t) => setForm({ ...form, goalTrait: t })}
        />
      )}
      <div className="grid grid-cols-2 gap-3">
        <WheelPicker
          label={form.goalKind === "completions" ? "Completions" : form.goalKind === "trait_level" ? "Reach level" : "Reach tier"}
          value={validTarget ? form.goalTarget : (targetOptions[0]?.value ?? 1)}
          options={targetOptions}
          onChange={(goalTarget) => setForm({ ...form, goalTarget })}
        />
        <div className="flex flex-col justify-center gap-1 text-xs text-zinc-500">
          {form.goalKind === "completions"
            ? "Completions of items that train your focus traits, from today."
            : goalTrait && now
              ? `${getTrait(goalTrait)!.short} is level ${now.level}, ${TIERS[now.tier]!.name} today.`
              : "Pick a focus trait first."}
        </div>
      </div>
      <Segmented label="Deadline" value={form.weeks} options={DEADLINES} onChange={(weeks) => setForm({ ...form, weeks })} />
      <button className="btn btn-primary self-start" disabled={busy || (form.goalKind !== "completions" && !goalTrait)}>
        Start chapter
      </button>
    </form>
  );
}

function PastChapters({ chapters }: { chapters: ChapterData[] }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="eyebrow">Past chapters</h2>
      <ul className="flex flex-col gap-2">
        {chapters.map((c) => (
          <li key={c.id} className="card flex flex-col gap-2 p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-medium text-zinc-100">{c.title}</p>
                <p className="text-[11px] text-zinc-500">
                  {c.goalLabel} · {c.daysIn} days · finished {c.completedOn}
                </p>
              </div>
              <TraitChips traits={c.focusTraits} size={12} />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {c.focusTraits.map((t) => {
                const from = c.startLevels[t] ?? 1;
                const to = c.endLevels?.[t] ?? from;
                return (
                  <span key={t} className="trait-chip" style={{ "--trait": getTrait(t)!.color } as CSSProperties}>
                    <TraitIcon trait={t} size={12} /> Lv {from} → {to}
                  </span>
                );
              })}
            </div>
            {c.review && (c.review.wentWell || c.review.hard || c.review.carryOver) && (
              <dl className="grid gap-1 text-xs">
                {c.review.wentWell && <ReviewLine k="Went well" v={c.review.wentWell} />}
                {c.review.hard && <ReviewLine k="Hard" v={c.review.hard} />}
                {c.review.carryOver && <ReviewLine k="Carry over" v={c.review.carryOver} />}
              </dl>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function ReviewLine({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex gap-2">
      <dt className="w-20 shrink-0 text-zinc-500">{k}</dt>
      <dd className="text-zinc-300">{v}</dd>
    </div>
  );
}

// ---------------------------------------------------------------- persistence

function Persistence({ data }: { data: JourneyData }) {
  const p = data.persistence;
  const stats = [
    { label: "Active days", value: p.activeDays },
    { label: "Completions", value: p.totalCompletions },
    { label: "Best streak", value: `${p.longestStreak}d` },
    { label: "Comebacks", value: p.comebacks },
    { label: "Minimum days", value: p.minimumCompletions },
    { label: "Chapters", value: p.chaptersCompleted },
  ];
  return (
    <section className="card flex flex-col gap-3 p-4">
      <h2 className="eyebrow">
        <RotateCcw className="h-3.5 w-3.5" /> What has added up
      </h2>
      <dl className="grid grid-cols-3 gap-x-2 gap-y-3">
        {stats.map((s) => (
          <div key={s.label}>
            <dt className="text-[11px] text-zinc-500">{s.label}</dt>
            <dd className="stat-value text-lg">{s.value}</dd>
          </div>
        ))}
      </dl>
      <div>
        <p className="meta mb-1.5">Active days per week, last 12 weeks</p>
        <div className="flex h-14 items-end gap-1" role="img" aria-label="Active days per week">
          {p.weeks.map((w) => (
            <span key={w.weekStart} className="flex-1 rounded-sm bg-accent" style={{ height: `${Math.max(6, (w.activeDays / 7) * 100)}%`, opacity: w.activeDays === 0 ? 0.15 : 0.35 + (w.activeDays / 7) * 0.65 }} title={`${w.weekStart}: ${w.activeDays} days`} />
          ))}
        </div>
      </div>
      {p.recentReturns.length > 0 && (
        <p className="text-[11px] text-zinc-500">
          Came back after a break on {p.recentReturns.slice(0, 3).join(", ")}. Every return is counted, not every miss.
        </p>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- inspiration

const KINDS = [
  { value: "quote" as const, label: "Quote" },
  { value: "image" as const, label: "Image" },
  { value: "person" as const, label: "Role model" },
];

function InspirationWall({ items, openForm, onChanged }: { items: InspirationData[]; openForm: boolean; onChanged: () => void }) {
  const toast = useToast();
  const [adding, setAdding] = useState(openForm || items.length === 0);
  const [form, setForm] = useState({ kind: "quote" as "quote" | "image" | "person", text: "", author: "", imageUrl: "", traits: [] as TraitKey[] });

  async function add(e: FormEvent) {
    e.preventDefault();
    try {
      await api("/api/inspirations", { body: { ...form, author: form.author || null, imageUrl: form.kind === "image" ? form.imageUrl || null : null } });
      setForm({ ...form, text: "", author: "", imageUrl: "", traits: [] });
      setAdding(false);
      onChanged();
    } catch (err) {
      toast("error", (err as Error).message);
    }
  }

  async function remove(id: string) {
    try {
      await api(`/api/inspirations/${id}`, { method: "DELETE" });
      onChanged();
    } catch (err) {
      toast("error", (err as Error).message);
    }
  }

  return (
    <section id="inspiration" className="flex scroll-mt-4 flex-col gap-2">
      <div className="flex items-center justify-between">
        <h2 className="eyebrow">Inspiration wall</h2>
        {!adding && (
          <button className="btn btn-ghost px-3 py-1.5 text-xs" onClick={() => setAdding(true)}>
            <Plus className="h-3.5 w-3.5" /> Add
          </button>
        )}
      </div>
      {adding && (
        <form onSubmit={add} className="card flex flex-col gap-3 p-4">
          <Segmented label="Kind" value={form.kind} options={KINDS} onChange={(kind) => setForm({ ...form, kind })} />
          <textarea
            className="input min-h-16"
            placeholder={form.kind === "person" ? "What do they do that you admire?" : form.kind === "image" ? "What does this image remind you of?" : "The quote"}
            value={form.text}
            onChange={(e) => setForm({ ...form, text: e.target.value })}
            required
            maxLength={400}
            rows={2}
          />
          <input className="input" placeholder={form.kind === "person" ? "Their name" : "Author (optional)"} value={form.author} onChange={(e) => setForm({ ...form, author: e.target.value })} maxLength={120} />
          {form.kind === "image" && (
            <input className="input" type="url" placeholder="https://… image link" value={form.imageUrl} onChange={(e) => setForm({ ...form, imageUrl: e.target.value })} required pattern="https://.*" maxLength={500} />
          )}
          <TraitPicker label="Related traits (optional)" hint={false} value={form.traits} onChange={(traits) => setForm({ ...form, traits })} />
          <div className="flex gap-2">
            <button className="btn btn-primary">Save</button>
            {items.length > 0 && (
              <button type="button" className="btn btn-ghost" onClick={() => setAdding(false)}>
                Cancel
              </button>
            )}
          </div>
        </form>
      )}
      {items.length > 0 && (
        <ul className="stagger grid gap-2 sm:grid-cols-2">
          {items.map((i) => {
            const Icon = i.kind === "image" ? ImageIcon : i.kind === "person" ? User : Quote;
            return (
              <li key={i.id} className="card group relative flex flex-col gap-2 overflow-hidden p-3">
                {i.kind === "image" && i.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={i.imageUrl} alt="" referrerPolicy="no-referrer" loading="lazy" className="-mx-3 -mt-3 mb-1 aspect-[16/9] w-[calc(100%+1.5rem)] max-w-none object-cover" />
                )}
                <div className="flex gap-2">
                  <Icon className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-zinc-200">{i.text}</p>
                    {i.author && <p className="mt-1 text-xs text-zinc-500">{i.kind === "person" ? i.author : `· ${i.author}`}</p>}
                  </div>
                  <button type="button" className="icon-btn icon-btn-danger h-7 w-7 shrink-0" onClick={() => remove(i.id)} aria-label="Remove">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <TraitChips traits={i.traits} size={12} />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
