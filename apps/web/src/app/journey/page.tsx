"use client";

import { Suspense, useCallback, useEffect, useState, type CSSProperties, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { TIERS, badgeText, getTrait, goalLabel, stageName, tierName, traitShort, type ChapterGoalKind, type LoopStage, type TraitKey } from "@habit-fire/core";
import { BookOpen, Image as ImageIcon, Plus, Quote, RotateCcw, Trash2, User, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Segmented } from "@/components/ui/Segmented";
import { WheelPicker, numberOptions, numberRange } from "@/components/ui/WheelPicker";
import { TraitChips, TraitPicker } from "@/components/traits/TraitPicker";
import { TraitIcon } from "@/components/art/TraitIcon";
import { CoinIcon } from "@/components/art/Coin";
import { LoopRing, milestoneText } from "@/components/loop/LoopRing";
import { useToast } from "@/components/Toasts";
import { useCelebrate } from "@/components/celebrate/CelebrationProvider";
import { refreshAppearance } from "@/components/Appearance";
import { api, type ChapterCompleteResult, type ChapterData, type InspirationData, type JourneyData } from "@/lib/api";
import { useI18n, useT } from "@/lib/i18n";
import { traitColor } from "@/lib/palette";

export default function JourneyPage() {
  return (
    <Suspense
      fallback={
        <AppShell>
          <div className="skeleton h-72" />
        </AppShell>
      }
    >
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
  const m = useT();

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

  return (
    <AppShell>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start">
        <div className="flex flex-col gap-4 lg:sticky lg:top-4">
          <section className="card flex flex-col gap-3 p-4">
            <h2 className="eyebrow">{m.journey.growthLoop}</h2>
            <LoopRing stage={stage} missed={data.comebackNow} selected={selected} onSelect={(s) => setSelected(s === selected ? null : s)} />
            <div className="rounded-lg border border-line p-3">
              <p className="text-sm font-medium text-zinc-100">
                {stageName(m, shown)}
                {shown === stage && <span className="ml-2 text-xs font-normal text-accent">{m.journey.youAreHere}</span>}
              </p>
              <p className="mt-1 text-xs text-zinc-400">{m.journey.stageHelp[shown]}</p>
              {shown === stage && milestoneText(m, data.milestone) && <p className="mt-2 text-xs text-accent">{milestoneText(m, data.milestone)}</p>}
            </div>
            <p className="text-[11px] text-zinc-500">{m.journey.loopNote}</p>
          </section>
          <Persistence data={data} />
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          {data.chapter ? (
            <ActiveChapter chapter={data.chapter} onChanged={load} />
          ) : creating ? (
            <ChapterForm
              data={data}
              onCancel={() => setCreating(false)}
              onCreated={() => {
                setCreating(false);
                void load();
              }}
            />
          ) : (
            <section className="card flex flex-col items-start gap-2 p-4">
              <h2 className="eyebrow">
                <BookOpen className="h-3.5 w-3.5" /> {data.pastChapters.length > 0 ? m.journey.nextChapter : m.journey.firstChapter}
              </h2>
              <p className="font-medium text-zinc-100">{m.journey.whoNext}</p>
              <p className="text-xs text-zinc-400">
                {data.pastChapters.length > 0
                  ? m.journey.carriedOver(data.pastChapters[0]!.review?.carryOver || m.journey.keepGoing)
                  : m.journey.firstChapterBody}
              </p>
              <button className="btn btn-primary mt-1" onClick={() => setCreating(true)}>
                <Plus className="h-4 w-4" /> {m.journey.startChapter}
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
  const m = useT();
  const celebrate = useCelebrate();
  const [review, setReview] = useState({ wentWell: "", hard: "", carryOver: "" });
  const [busy, setBusy] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const color = ch.focusTraits[0] ? traitColor(ch.focusTraits[0]) : undefined;

  async function complete(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api<ChapterCompleteResult>(`/api/chapters/${ch.id}/complete`, { body: review });
      celebrate({
        kind: "chapter",
        title: ch.title,
        colors: ch.focusTraits.map((t) => getTrait(t)?.color).filter((c): c is string => Boolean(c)),
      });
      toast("achievement", m.journey.chapterComplete(res.coins));
      for (const b of res.badgesUnlocked) toast("achievement", m.journey.badgeEarned(badgeText(m, b).name));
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
      toast("info", m.journey.chapterClosed);
      onChanged();
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className={`card flex flex-col gap-3 p-4 ${ch.progress.met ? "card-active" : ""}`}
      style={color ? ({ "--meter-color": color } as CSSProperties) : undefined}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="eyebrow">
            <BookOpen className="h-3.5 w-3.5" /> {m.journey.currentChapter(ch.daysIn)}
          </h2>
          <p className="mt-1 font-display text-xl font-semibold text-zinc-100">{ch.title}</p>
          {ch.identity && <p className="text-sm text-zinc-300">{m.journey.becoming(ch.identity)}</p>}
        </div>
        <TraitChips traits={ch.focusTraits} showNames size={13} />
      </div>
      {ch.why && <p className="border-l-2 border-line pl-3 text-xs text-zinc-400">{ch.why}</p>}
      <div>
        <div className="flex items-baseline justify-between text-xs">
          <span className="font-medium text-zinc-200">{m.journey.goal(goalLabel(m, ch))}</span>
          <span className="tabular-nums text-zinc-500">
            {ch.progress.value}/{ch.progress.target}
            {ch.daysLeft != null && ` · ${ch.daysLeft >= 0 ? m.journey.daysLeft(ch.daysLeft) : m.journey.daysOver(-ch.daysLeft)}`}
          </span>
        </div>
        <div className="meter meter-lg mt-1.5">
          <div className="bar-fill meter-fill" style={{ width: `${Math.round(ch.progress.ratio * 100)}%` }} />
        </div>
      </div>

      {ch.progress.met ? (
        <form onSubmit={complete} className="flex flex-col gap-2 border-t border-line pt-3">
          <p className="font-medium text-zinc-100">{m.journey.goalReachedReview}</p>
          <ReviewField label={m.journey.wentWellQ} value={review.wentWell} onChange={(wentWell) => setReview({ ...review, wentWell })} />
          <ReviewField label={m.journey.hardQ} value={review.hard} onChange={(hard) => setReview({ ...review, hard })} />
          <ReviewField label={m.journey.carryQ} value={review.carryOver} onChange={(carryOver) => setReview({ ...review, carryOver })} />
          <button className="btn btn-primary self-start" disabled={busy}>
            {m.journey.completeChapter} <CoinIcon size={14} /> 150
          </button>
        </form>
      ) : (
        <div className="flex justify-end">
          <button type="button" className="btn btn-ghost px-3 py-1.5 text-xs" disabled={busy} onClick={close} onBlur={() => setConfirmClose(false)}>
            {confirmClose ? m.journey.confirmClose : m.journey.closeEarly}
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

const GOAL_KINDS: ChapterGoalKind[] = ["trait_level", "trait_tier", "completions"];
const DEADLINES = [0, 4, 8, 12];

function ChapterForm({ data, onCancel, onCreated }: { data: JourneyData; onCancel: () => void; onCreated: () => void }) {
  const toast = useToast();
  const m = useT();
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
        ? TIERS.filter((t) => t.index > (now?.tier ?? 0)).map((t) => ({
            value: t.index,
            label: tierName(m, t.index),
          }))
        : numberOptions(numberRange(5, 300, 5, [form.goalTarget]));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (form.focusTraits.length === 0) return toast("error", m.journey.pickFocusTrait);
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
      toast("info", m.journey.chapterStarted);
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
        <h2 className="font-semibold">{m.journey.newChapter}</h2>
        <button type="button" onClick={onCancel} aria-label={m.common.close}>
          <X className="h-4 w-4 text-zinc-400" />
        </button>
      </div>
      <input
        className="input"
        placeholder={m.journey.namePlaceholder}
        value={form.title}
        onChange={(e) => setForm({ ...form, title: e.target.value })}
        required
        maxLength={120}
      />
      <label className="flex flex-col gap-1 text-xs text-zinc-400">
        {m.journey.becomingLabel}
        <input
          className="input"
          placeholder={m.journey.becomingPlaceholder}
          value={form.identity}
          onChange={(e) => setForm({ ...form, identity: e.target.value })}
          maxLength={240}
        />
      </label>
      <label className="flex flex-col gap-1 text-xs text-zinc-400">
        {m.journey.whyLabel}
        <textarea className="input min-h-16" value={form.why} onChange={(e) => setForm({ ...form, why: e.target.value })} maxLength={400} rows={2} />
      </label>
      <TraitPicker label={m.journey.focusTraits} hint={false} value={form.focusTraits} onChange={(focusTraits) => setForm({ ...form, focusTraits })} />
      <Segmented
        label={m.journey.goalLabel}
        value={form.goalKind}
        options={GOAL_KINDS.map((value) => ({
          value,
          label: m.journey.goalKinds[value],
        }))}
        onChange={setKind}
      />
      {form.goalKind !== "completions" && form.focusTraits.length > 1 && (
        <Segmented
          label={m.journey.forTrait}
          value={goalTrait ?? form.focusTraits[0]!}
          options={form.focusTraits.map((t) => ({
            value: t,
            label: traitShort(m, t),
          }))}
          onChange={(t) => setForm({ ...form, goalTrait: t })}
        />
      )}
      <div className="grid grid-cols-2 gap-3">
        <WheelPicker
          label={form.goalKind === "completions" ? m.journey.completions : form.goalKind === "trait_level" ? m.journey.reachLevel : m.journey.reachTier}
          value={validTarget ? form.goalTarget : (targetOptions[0]?.value ?? 1)}
          options={targetOptions}
          onChange={(goalTarget) => setForm({ ...form, goalTarget })}
        />
        <div className="flex flex-col justify-center gap-1 text-xs text-zinc-500">
          {form.goalKind === "completions"
            ? m.journey.completionsHint
            : goalTrait && now
              ? m.journey.traitNow(traitShort(m, goalTrait), now.level, tierName(m, now.tier))
              : m.journey.pickTraitFirst}
        </div>
      </div>
      <Segmented
        label={m.journey.deadline}
        value={form.weeks}
        options={DEADLINES.map((value) => ({
          value,
          label: m.journey.deadlines[value]!,
        }))}
        onChange={(weeks) => setForm({ ...form, weeks })}
      />
      <button className="btn btn-primary self-start" disabled={busy || (form.goalKind !== "completions" && !goalTrait)}>
        {m.journey.startChapterBtn}
      </button>
    </form>
  );
}

function PastChapters({ chapters }: { chapters: ChapterData[] }) {
  const { m, fmt } = useI18n();
  return (
    <section className="flex flex-col gap-2">
      <h2 className="eyebrow">{m.journey.pastChapters}</h2>
      <ul className="flex flex-col gap-2">
        {chapters.map((c) => (
          <li key={c.id} className="card flex flex-col gap-2 p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-medium text-zinc-100">{c.title}</p>
                <p className="text-[11px] text-zinc-500">{m.journey.pastMeta(goalLabel(m, c), c.daysIn, c.completedOn ? fmt.longDate(c.completedOn) : "")}</p>
              </div>
              <TraitChips traits={c.focusTraits} size={12} />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {c.focusTraits.map((t) => {
                const from = c.startLevels[t] ?? 1;
                const to = c.endLevels?.[t] ?? from;
                return (
                  <span key={t} className="trait-chip" style={{ "--trait": traitColor(t) } as CSSProperties}>
                    <TraitIcon trait={t} size={12} /> {m.common.lv(from)} → {to}
                  </span>
                );
              })}
            </div>
            {c.review && (c.review.wentWell || c.review.hard || c.review.carryOver) && (
              <dl className="grid gap-1 text-xs">
                {c.review.wentWell && <ReviewLine k={m.journey.wentWell} v={c.review.wentWell} />}
                {c.review.hard && <ReviewLine k={m.journey.hard} v={c.review.hard} />}
                {c.review.carryOver && <ReviewLine k={m.journey.carryOver} v={c.review.carryOver} />}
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
      <dt className="w-24 shrink-0 text-zinc-500">{k}</dt>
      <dd className="text-zinc-300">{v}</dd>
    </div>
  );
}

// ---------------------------------------------------------------- persistence

function Persistence({ data }: { data: JourneyData }) {
  const { m, fmt } = useI18n();
  const p = data.persistence;
  const stats = [
    { label: m.journey.stats.activeDays, value: fmt.number(p.activeDays) },
    {
      label: m.journey.stats.completions,
      value: fmt.number(p.totalCompletions),
    },
    {
      label: m.journey.stats.bestStreak,
      value: m.common.daysShort(p.longestStreak),
    },
    { label: m.journey.stats.comebacks, value: fmt.number(p.comebacks) },
    {
      label: m.journey.stats.minimumDays,
      value: fmt.number(p.minimumCompletions),
    },
    { label: m.journey.stats.chapters, value: fmt.number(p.chaptersCompleted) },
  ];
  return (
    <section className="card flex flex-col gap-3 p-4">
      <h2 className="eyebrow">
        <RotateCcw className="h-3.5 w-3.5" /> {m.journey.addedUp}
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
        <p className="meta mb-1.5">{m.journey.perWeek}</p>
        <div className="flex h-14 items-end gap-1" role="img" aria-label={m.journey.perWeek}>
          {p.weeks.map((w) => (
            <span
              key={w.weekStart}
              className="flex-1 rounded-sm bg-accent"
              style={{
                height: `${Math.max(6, (w.activeDays / 7) * 100)}%`,
                opacity: w.activeDays === 0 ? 0.15 : 0.35 + (w.activeDays / 7) * 0.65,
              }}
              title={m.journey.weekBar(fmt.dayMonth(w.weekStart), w.activeDays)}
            />
          ))}
        </div>
      </div>
      {p.recentReturns.length > 0 && (
        <p className="text-[11px] text-zinc-500">
          {m.journey.cameBack(
            p.recentReturns
              .slice(0, 3)
              .map((d) => fmt.dayMonth(d))
              .join(", "),
          )}
        </p>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- inspiration

const KINDS = ["quote", "image", "person"] as const;

function InspirationWall({ items, openForm, onChanged }: { items: InspirationData[]; openForm: boolean; onChanged: () => void }) {
  const toast = useToast();
  const m = useT();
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
        <h2 className="eyebrow">{m.journey.wall}</h2>
        {!adding && (
          <button className="btn btn-ghost px-3 py-1.5 text-xs" onClick={() => setAdding(true)}>
            <Plus className="h-3.5 w-3.5" /> {m.common.add}
          </button>
        )}
      </div>
      {adding && (
        <form onSubmit={add} className="card flex flex-col gap-3 p-4">
          <Segmented
            label={m.journey.kind}
            value={form.kind}
            options={KINDS.map((value) => ({
              value,
              label: m.journey.kinds[value],
            }))}
            onChange={(kind) => setForm({ ...form, kind })}
          />
          <textarea
            className="input min-h-16"
            placeholder={form.kind === "person" ? m.journey.personPlaceholder : form.kind === "image" ? m.journey.imagePlaceholder : m.journey.quotePlaceholder}
            value={form.text}
            onChange={(e) => setForm({ ...form, text: e.target.value })}
            required
            maxLength={400}
            rows={2}
          />
          <input
            className="input"
            placeholder={form.kind === "person" ? m.journey.theirName : m.journey.authorOptional}
            value={form.author}
            onChange={(e) => setForm({ ...form, author: e.target.value })}
            maxLength={120}
          />
          {form.kind === "image" && (
            <input
              className="input"
              type="url"
              placeholder={m.journey.imageLink}
              value={form.imageUrl}
              onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
              required
              pattern="https://.*"
              maxLength={500}
            />
          )}
          <TraitPicker label={m.journey.relatedTraits} hint={false} value={form.traits} onChange={(traits) => setForm({ ...form, traits })} />
          <div className="flex gap-2">
            <button className="btn btn-primary">{m.common.save}</button>
            {items.length > 0 && (
              <button type="button" className="btn btn-ghost" onClick={() => setAdding(false)}>
                {m.common.cancel}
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
                  <img
                    src={i.imageUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className="-mx-3 -mt-3 mb-1 aspect-[16/9] w-[calc(100%+1.5rem)] max-w-none object-cover"
                  />
                )}
                <div className="flex gap-2">
                  <Icon className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-zinc-200">{i.text}</p>
                    {i.author && <p className="mt-1 text-xs text-zinc-500">{i.kind === "person" ? i.author : `· ${i.author}`}</p>}
                  </div>
                  <button type="button" className="icon-btn icon-btn-danger h-7 w-7 shrink-0" onClick={() => remove(i.id)} aria-label={m.common.remove}>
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
