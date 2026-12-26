"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { habitHref } from "@/local/flags";
import Link from "next/link";
import { effortLabel, getTrait, questTitle, rhythmLabel, tierName, traitName, traitShort, type QuestMetric } from "@habit-fire/core";
import { Check, ChevronDown, Flag, Flame, Minus, Play, Plus, Shield, Star, Timer, TrendingUp, Zap } from "lucide-react";
import { AppShell } from "./AppShell";
import { ItemIcon } from "./ui/IconPicker";
import { EmptyState } from "./ui/EmptyState";
import { OrbitDecoration } from "./art/Decoration";
import { TraitIcon } from "./art/TraitIcon";
import { TraitChips } from "./traits/TraitPicker";
import { refreshAppearance } from "./Appearance";
import { useToast } from "./Toasts";
import { useCelebrate } from "./celebrate/CelebrationProvider";
import { useChapterMetCelebration, useRewardFeedback } from "./celebrate/useRewardFeedback";
import { celebrationsFromResult, celebrationsFromStateChange, quietNotes } from "./celebrate/fromResult";
import { LevelUpCards, LoopCard } from "./loop/LoopCard";
import { ReasonCard } from "./chapters/ReasonCard";
import { FOCUS_LOGGED_EVENT, useFocus } from "./focus/FocusProvider";
import { RHYTHM_COLOR } from "@/lib/palette";
import { api, newKey, type CompletionResult, type Project, type ProgressResult, type QueueItem, type TodayState } from "@/lib/api";
import { usePeek } from "@/lib/usePeek";
import { useDataChanged } from "@/lib/dataEvents";
import { keepOrder } from "@/lib/stableOrder";
import { useI18n, useT } from "@/lib/i18n";
import { useDailyQuote } from "@/lib/quote";
import { itemHue, taskHue, traitColor } from "@/lib/palette";
import { ColdStoneCard } from "@/components/ColdStoneCard";

const BUCKETS = ["morning", "afternoon", "evening", "anytime"] as const;

export function TodayHub() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [state, setState] = useState<TodayState | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [floaters, setFloaters] = useState<{ id: number; itemId: string; text: string }[]>([]);
  const [quickTitle, setQuickTitle] = useState("");
  const toast = useToast();
  const { m, locale } = useI18n();
  const quote = useDailyQuote(state?.today);
  // Training and quests start folded on phones so the page opens calm; wide screens have room and start open.
  const [traitsOpen, setTraitsOpen] = useState(false);
  const [questsOpen, setQuestsOpen] = useState(false);
  useEffect(() => {
    if (window.matchMedia("(min-width: 1024px)").matches) {
      setTraitsOpen(true);
      setQuestsOpen(true);
    }
  }, []);
  const mRef = useRef(m);
  mRef.current = m;
  const playCelebration = useCelebrate();
  const announce = useRewardFeedback();
  // A chapter whose criteria are all met (also from changes made off this screen) gets confetti once.
  useChapterMetCelebration(state?.loop.chapter);
  const stateRef = useRef<TodayState | null>(null);
  // Set while a completion is in flight so the following reload can spot a complete day or streak milestone.
  const watchChange = useRef(false);
  // A complete day only gets the full clip when it unlocked a complete-day badge (the 1st, the 7th).
  const milestoneDay = useRef(false);
  /** Order the habits and tasks were first shown in: a tick changes an item's look, never its place. */
  const order = useRef(new Map<string, number>());

  const load = useCallback(async () => {
    try {
      const next = await api<TodayState>("/api/state");
      if (watchChange.current) {
        watchChange.current = false;
        celebrationsFromStateChange(mRef.current, stateRef.current, next, milestoneDay.current, (text) => toast("xp", text)).forEach(playCelebration);
        milestoneDay.current = false;
      }
      const shown = { ...next, queue: keepOrder(order.current, next.queue) };
      stateRef.current = shown;
      setState(shown);
    } catch (err) {
      toast("error", (err as Error).message);
    }
  }, [toast, playCelebration]);

  // Paint last visit's state straight away; load() below swaps in the fresh one.
  usePeek<TodayState>("/api/state", (cached) => {
    if (stateRef.current) return;
    const shown = { ...cached, queue: keepOrder(order.current, cached.queue) };
    stateRef.current = shown;
    setState(shown);
  });

  usePeek<{ projects: Project[] }>("/api/projects", (r) => setProjects((cur) => (cur.length ? cur : r.projects)));

  // Sync or pull-to-refresh changed the data: re-read in place (same objects for unchanged items).
  useDataChanged(() => void load());

  useEffect(() => {
    void load();
    api<{ projects: Project[] }>("/api/projects")
      .then((r) => setProjects(r.projects))
      .catch(() => {});
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    // Focus on a duration habit adds minutes (and can complete it).
    window.addEventListener(FOCUS_LOGGED_EVENT, onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener(FOCUS_LOGGED_EVENT, onFocus);
    };
  }, [load]);

  function celebrate(itemId: string, res: CompletionResult) {
    const id = Date.now();
    const gains = res.traitGains.map((g) => `${traitShort(m, g.trait)} +${g.xp}`).join(" · ");
    setFloaters((f) => [
      ...f,
      {
        id,
        itemId,
        text: gains ? `+${res.xpAwarded} XP · ${gains}` : `+${res.xpAwarded} XP`,
      },
    ]);
    setTimeout(() => setFloaters((f) => f.filter((x) => x.id !== id)), 1600);
    if (res.momentumMultiplier > 1) toast("xp", res.momentumMultiplier >= 1.5 ? m.toasts.momentum150 : m.toasts.momentum125);
    for (const g of res.traitGains) if (g.gated && g.xp > 0) toast("info", m.toasts.atGate(traitName(m, g.trait)));
    for (const q of res.questsCompleted) toast("quest", m.toasts.questComplete(questTitle(m, q), q.rewardXp, q.rewardCoins));
    // Badges with their XP, a chapter whose criteria are now all met (confetti), the day's streak boost.
    announce(res, stateRef.current?.today);
    for (const note of quietNotes(m, res)) toast("info", note);
    milestoneDay.current = res.badgesUnlocked.some((b) => b.key.startsWith("complete_"));
    celebrationsFromResult(res).forEach(playCelebration);
    watchChange.current = true;
    refreshAppearance();
  }

  async function toggle(item: QueueItem) {
    if (busyId) return;
    setBusyId(item.id);
    try {
      if (item.done) {
        await api("/api/completions", {
          method: "DELETE",
          body: { entityType: item.kind, entityId: item.id },
        });
        refreshAppearance();
      } else {
        const res = await api<CompletionResult>("/api/completions", {
          body: {
            entityType: item.kind,
            entityId: item.id,
            idempotencyKey: newKey(),
          },
        });
        celebrate(item.id, res);
      }
      await load();
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  async function progress(item: QueueItem, delta: number) {
    if (busyId) return;
    setBusyId(item.id);
    try {
      const res = await api<ProgressResult>(`/api/habits/${item.id}/progress`, {
        body: { delta },
      });
      if (res.completion) celebrate(item.id, res.completion);
      await load();
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  async function quickAdd(e: FormEvent) {
    e.preventDefault();
    const title = quickTitle.trim();
    if (!title) return;
    setQuickTitle("");
    try {
      await api("/api/tasks", { body: { title, status: "today" } });
      await load();
    } catch (err) {
      toast("error", (err as Error).message);
    }
  }

  if (!state) {
    return (
      <AppShell>
        <div className="skeleton h-40" />
        <div className="skeleton h-16" />
        <div className="skeleton h-24" />
        <div className="skeleton h-24" />
      </AppShell>
    );
  }

  const { day, profile } = state;
  const habitsByBucket = BUCKETS.map((key) => ({
    key,
    label: m.buckets[key],
    items: state.queue.filter((q) => q.kind === "habit" && q.timeBucket === key),
  })).filter((b) => b.items.length > 0);
  const taskItems = state.queue.filter((q) => q.kind === "task");

  // Traits in play today: those linked to today's queue.
  const todayTraits = new Map<string, { due: number; done: number }>();
  for (const q of state.queue) {
    for (const t of q.traits) {
      const e = todayTraits.get(t) ?? { due: 0, done: 0 };
      e.due++;
      if (q.done) e.done++;
      todayTraits.set(t, e);
    }
  }
  const traitCards = state.traits.filter((t) => todayTraits.has(t.key));
  const weights = Object.fromEntries(state.traits.map((t) => [t.key, t.xp]));

  return (
    <AppShell>
      {/* Phones: hero, traits and quests, then the queue. Wide screens: hero and queue on the left, traits and quests beside them. */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:grid-rows-[auto_auto_1fr] lg:items-start lg:gap-8">
        <div className="flex min-w-0 flex-col gap-5 lg:col-start-1 lg:row-start-1">
            <section className="card relative overflow-hidden p-4 sm:p-5">
              <OrbitDecoration weights={weights} className="absolute -right-14 -top-14 h-44 w-44" />
              <div className="relative flex flex-col gap-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="meta">{m.today.rhythm}</p>
                    <p
                      className="font-display text-2xl font-semibold"
                      style={{
                        color: day.rhythm === "none" ? undefined : RHYTHM_COLOR[day.rhythm],
                      }}
                    >
                      {rhythmLabel(m, day.rhythm)}
                    </p>
                    <p className="mt-0.5 text-xs text-zinc-400">
                      {m.today.doneOfShort(day.completedCount, day.dueCount)}
                      {day.xpMultiplier > 1 && <span className="text-coin"> · XP x{day.xpMultiplier}</span>}
                    </p>
                  </div>
                  <RhythmRing ratio={day.ratio} color={RHYTHM_COLOR[day.rhythm] ?? "var(--accent)"} />
                </div>
                {/* Streak, done and XP share one line at every width; sizes follow the card (container units). */}
                <div className="today-stats">
                  <div className="today-stats-nums">
                    <div className="today-stat" title={m.common.streakLabel}>
                      <span className="today-stat-icon bg-[color-mix(in_srgb,#ff8a3d_16%,transparent)] text-[#ff8a3d]">
                        <Flame strokeWidth={2.4} />
                      </span>
                      <span className="today-stat-value">{state.streakIncludingToday}</span>
                    </div>
                    <div className="today-stat-sep" aria-hidden />
                    <div className="today-stat" title={m.today.doneOfShort(day.completedCount, day.dueCount)}>
                      <span className="today-stat-icon bg-accent/15 text-accent">
                        <Check strokeWidth={2.6} />
                      </span>
                      <span className="today-stat-value">
                        {day.completedCount}
                        <span className="today-stat-unit">/{day.dueCount}</span>
                      </span>
                    </div>
                    <div className="today-stat-sep" aria-hidden />
                    <div className="today-stat" title={`${profile.totalXp.toLocaleString(locale)} XP`}>
                      <span className="today-stat-icon today-xp-chip">
                        <Zap strokeWidth={2.4} />
                      </span>
                      <span className="today-stat-value">
                        {profile.totalXp.toLocaleString(locale)}
                        <span className="today-stat-unit ml-[0.2em]">XP</span>
                      </span>
                    </div>
                  </div>
                </div>
                {state.xpBoost && (
                  <p className="xp-boost" title={state.xpBoost.kind === "week" ? m.rewards.boostWeekHint(state.xpBoost.days) : m.rewards.boostMonthHint(state.xpBoost.days)}>
                    <Zap strokeWidth={2.6} />
                    {state.xpBoost.kind === "week" ? m.rewards.boostWeek : m.rewards.boostMonth}
                  </p>
                )}
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="font-semibold text-zinc-200">{m.common.level(profile.level.level)}</span>
                      <span className="inline-flex items-center gap-1 tabular-nums" title={m.common.shieldsLabel}>
                        <Shield className="h-3.5 w-3.5 text-info" aria-hidden /> {profile.streakShields}
                      </span>
                    </span>
                    <span className="tabular-nums">
                      {profile.level.currentLevelXp} / {profile.level.nextLevelXp} XP
                    </span>
                  </div>
                  <div className="meter meter-lg mt-1.5">
                    <div
                      className="bar-fill meter-fill"
                      style={{
                        width: `${Math.round(profile.level.progress * 100)}%`,
                      }}
                    />
                  </div>
                </div>
                {state.momentum && (
                  <span className="animate-pop self-start rounded bg-coin/10 px-2 py-0.5 text-xs font-semibold text-coin">
                    {state.momentumCount >= 4 ? m.rhythm.momentum150 : m.rhythm.momentum125}
                  </span>
                )}
              </div>
            </section>
          <blockquote className="motto-hero">{quote}</blockquote>
          {state.loop.reason && <ReasonCard reason={state.loop.reason} />}
          <LoopCard loop={state.loop} queue={state.queue} busy={busyId !== null} onComplete={toggle} onChanged={load} />
          <LevelUpCards items={state.loop.accelerations} onChanged={load} />
          <ColdStoneCard hideWhenWarm refreshKey={state.queue.filter((q) => q.done).length} />
        </div>

        {(traitCards.length > 0 || state.quests.length > 0) && (
          <div className="flex flex-col gap-5 lg:col-start-2 lg:row-span-3 lg:row-start-1">
            {traitCards.length > 0 && (
              <section className="card flex flex-col p-4">
                <div className="flex items-center justify-between">
                  <button type="button" className="eyebrow fold-toggle" aria-expanded={traitsOpen} onClick={() => setTraitsOpen((v) => !v)}>
                    <TrendingUp className="h-3.5 w-3.5" /> {m.today.trainingToday}
                    <ChevronDown className="fold-chevron h-3.5 w-3.5" data-open={traitsOpen} />
                  </button>
                  <Link href="/profile#traits" className="text-xs text-zinc-400 hover:text-zinc-200">
                    {m.today.allTraits}
                  </Link>
                </div>
                <div className="fold" data-open={traitsOpen}><div className="fold-inner"><div className="grid gap-3 pt-4 sm:grid-cols-2 lg:grid-cols-1">
                  {traitCards.map((t) => {
                    const def = getTrait(t.key)!;
                    const e = todayTraits.get(t.key)!;
                    return (
                      <div key={t.key} className="flex items-center gap-3" style={{ "--meter-color": traitColor(def.key) } as CSSProperties}>
                        <span className="trait-chip h-8 w-8 shrink-0 justify-center" style={{ "--trait": traitColor(def.key) } as CSSProperties}>
                          <TraitIcon trait={t.key} size={18} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline justify-between gap-2 text-sm">
                            <span className="truncate font-medium" style={{ color: traitColor(t.key) }}>{traitShort(m, t.key)}</span>
                            <span className="shrink-0 text-[11px] text-zinc-500">
                              {m.common.lv(t.level)} · {tierName(m, t.tier)}
                              {t.gated && ` · ${m.today.atGate}`}
                            </span>
                          </div>
                          <div className="meter mt-1">
                            <div
                              className="bar-fill meter-fill"
                              style={{
                                width: `${Math.round(t.progress * 100)}%`,
                              }}
                            />
                          </div>
                          <p className="mt-1 text-[11px] text-zinc-500">{m.today.traitToday(e.done, e.due, t.thisWeekDays)}</p>
                        </div>
                      </div>
                    );
                  })}
                </div></div></div>
              </section>
            )}

            {state.quests.length > 0 && (
              <section className="card flex flex-col p-4">
                <button type="button" className="eyebrow fold-toggle" aria-expanded={questsOpen} onClick={() => setQuestsOpen((v) => !v)}>
                  <Flag className="h-3.5 w-3.5" /> {m.today.quests}
                  <ChevronDown className="fold-chevron h-3.5 w-3.5" data-open={questsOpen} />
                </button>
                <div className="fold" data-open={questsOpen}><div className="fold-inner"><div className="flex flex-col gap-3 pt-4">
                {state.quests.map((q) => {
                  const color = q.trait && getTrait(q.trait) ? traitColor(q.trait) : undefined;
                  return (
                    <div
                      key={q.id}
                      className={`flex items-center gap-3 ${q.completed ? "opacity-60" : ""}`}
                      style={color ? ({ "--meter-color": color } as CSSProperties) : undefined}
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line text-zinc-400">
                        {q.completed ? (
                          <Check className="h-4 w-4 text-coin" />
                        ) : q.trait ? (
                          <TraitIcon trait={q.trait} size={16} />
                        ) : (
                          <Flag className="h-4 w-4" />
                        )}
                      </span>
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <div className="flex items-center justify-between gap-2 text-sm">
                          <span className={q.questType === "weekly" ? "font-semibold text-zinc-100" : "text-zinc-200"}>
                            {q.questType === "weekly" && <span className="meta mr-1.5">{m.today.weekly}</span>}
                            {questTitle(m, {
                              ...q,
                              metric: q.metric as QuestMetric,
                            })}
                          </span>
                          <span className="shrink-0 text-xs text-zinc-500">
                            {q.progressCount}/{q.targetCount}
                          </span>
                        </div>
                        <div className="meter">
                          <div
                            className="bar-fill meter-fill"
                            style={{
                              width: `${(q.progressCount / q.targetCount) * 100}%`,
                            }}
                          />
                        </div>
                        <span className="text-[11px] text-zinc-500">
                          {m.common.plusXp(q.rewardXp)} · {m.common.plusCoins(q.rewardCoins)}
                        </span>
                      </div>
                    </div>
                  );
                })}
                </div></div></div>
              </section>
            )}
          </div>
        )}

        <div className="flex min-w-0 flex-col gap-6 lg:col-start-1 lg:row-start-2">
          {state.queue.length === 0 && (
            <EmptyState glyph="calendar" title={m.today.nothingPlanned}>
              {m.today.nothingPlannedBody}
            </EmptyState>
          )}

          {/* Time-of-day groups sit side by side on wide screens instead of leaving half rows empty. */}
          <div className={`grid items-start gap-x-4 gap-y-7`}>
            {habitsByBucket.map((bucket) => (
              <section key={bucket.key} className="stagger flex flex-col gap-2">
                <h2 className="eyebrow">{bucket.label}</h2>
                <div className="grid gap-2">
                  {bucket.items.map((item) => (
                    <QueueRow
                      key={item.id}
                      item={item}
                      busy={busyId === item.id}
                      floater={floaters.find((f) => f.itemId === item.id)?.text}
                      onToggle={toggle}
                      onProgress={progress}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>

          <section className="stagger flex flex-col gap-2">
            <h2 className="eyebrow">{m.today.tasks}</h2>
            {taskItems.length > 0 && (
              <div className={`grid gap-2`}>
                {taskItems.map((item) => (
                  <QueueRow
                    key={item.id}
                    item={item}
                    projectColor={projects.find((p) => p.id === item.projectId)?.colorHex}
                    busy={busyId === item.id}
                    floater={floaters.find((f) => f.itemId === item.id)?.text}
                    onToggle={toggle}
                    onProgress={progress}
                  />
                ))}
              </div>
            )}
            <form onSubmit={quickAdd} className={`flex gap-2`}>
              <input
                className="input"
                placeholder={m.today.addTaskPlaceholder}
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                maxLength={200}
              />
              <button className="btn btn-ghost" aria-label={m.today.addTask}>
                <Plus className="h-4 w-4" />
              </button>
            </form>
            {state.inboxCount > 0 && (
              <Link href="/tasks?list=all" className="text-xs text-zinc-500 hover:text-zinc-300">
                {m.today.undatedWaiting(state.inboxCount)}
              </Link>
            )}
          </section>
        </div>
      </div>
    </AppShell>
  );
}

function RhythmRing({ ratio, color }: { ratio: number; color: string }) {
  const r = 22;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(1, ratio));
  return (
    <svg width={56} height={56} viewBox="0 0 56 56" className="shrink-0 text-zinc-200" aria-hidden>
      <circle cx={28} cy={28} r={r} fill="none" stroke="var(--line)" strokeWidth={5} />
      <circle
        cx={28}
        cy={28}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={5}
        strokeLinecap="round"
        strokeDasharray={`${c * pct} ${c}`}
        transform="rotate(-90 28 28)"
        style={{ transition: "stroke-dasharray var(--dur-emphasis) var(--ease-out)" }}
      />
      <text x={28} y={32} textAnchor="middle" fontSize={12} fontWeight={600} fill="currentColor">
        {Math.round(pct * 100)}%
      </text>
    </svg>
  );
}

function QueueRow({
  item,
  projectColor,
  busy,
  floater,
  onToggle,
  onProgress,
}: {
  item: QueueItem;
  projectColor?: string;
  busy: boolean;
  floater?: string;
  onToggle: (item: QueueItem) => void;
  onProgress: (item: QueueItem, delta: number) => void;
}) {
  const focus = useFocus();
  const m = useT();
  const running = focus.timer?.target?.id === item.id;
  const measured = item.kind === "habit" && item.trackingType !== "binary";
  const unit = item.trackingType === "pomodoro" ? `× ${item.pomodoroMinutes}′` : (item.unit ?? "");
  const step = 1;

  return (
    <div
      className={`card lift relative flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-2.5 sm:px-4 sm:py-3 ${
        item.done ? "text-zinc-500 opacity-70" : "text-zinc-100"
      } ${running ? "card-active" : ""}`}
    >
      {floater && (
        <span className="animate-float-up pointer-events-none absolute right-4 top-0 max-w-[90%] truncate text-xs font-semibold text-coin">{floater}</span>
      )}
      {/* Only the tick completes; tapping the rest of the row opens the item. */}
      <div className="flex min-w-0 flex-1 basis-0 items-center gap-1">
      <button
        type="button"
        onClick={() => onToggle(item)}
        disabled={busy}
        className="-my-1.5 -ml-1.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
        aria-pressed={item.done}
        aria-label={item.done ? m.today.undoItem(item.title) : m.today.completeItem(item.title)}
        title={item.done ? m.today.undoItem(item.title) : m.today.completeItem(item.title)}
      >
        <span
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors duration-[var(--dur-small)] ${
            item.done ? "animate-check border-accent bg-accent text-[var(--on-accent)]" : "border-zinc-600 bg-base hover:border-accent"
          }`}
        >
          {item.done && <Check className="h-3.5 w-3.5 stroke-[3]" />}
        </span>
      </button>
      <Link
        href={item.kind === "habit" ? habitHref(item.id) : `/tasks?task=${item.id}`}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-lg py-0.5 pr-1 text-left"
      >
        <ItemIcon icon={item.icon} className="text-xl" />
        <span className="min-w-0">
          <span className={`block truncate text-sm font-medium transition-colors duration-[var(--dur-base)] ${item.done ? "line-through" : ""}`} style={{ color: item.kind === "task" ? (item.done ? undefined : taskHue(item, projectColor)) : itemHue(item) }}>
            {item.isMit && <Star className="mr-1 inline h-3.5 w-3.5 fill-coin text-coin" />}
            {item.title}
          </span>
          <span className="meta flex flex-wrap items-center gap-x-1.5">
            <TraitChips traits={item.traits} customTraits={item.customTraits} size={12} />
            {item.kind === "habit" && item.habitStreak > 0 && <span>{m.today.habitStreak(item.habitStreak)}</span>}
            {item.done && item.xpAwarded != null && <span>· +{item.xpAwarded} XP</span>}
          </span>
          {measured && (
            <span className="meter mt-1.5 w-40 max-w-full">
              <span
                className="bar-fill meter-fill"
                style={{
                  width: `${Math.min(100, (item.progressValue / item.targetValue) * 100)}%`,
                }}
              />
            </span>
          )}
        </span>
      </Link>
      </div>

      <div className={`flex shrink-0 items-center gap-1.5 ${measured && !item.done ? "w-full justify-end" : ""}`}>
        {measured && !item.done && (
          <>
            <button
              type="button"
              className="btn btn-ghost px-2 py-1"
              disabled={busy || item.progressValue <= 0}
              onClick={() => onProgress(item, -step)}
              aria-label={m.today.decrease}
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="min-w-16 text-center text-xs text-zinc-400">
              {item.progressValue}/{item.targetValue}
              {unit && ` ${unit}`}
            </span>
            <button type="button" className="btn btn-ghost px-2 py-1" disabled={busy} onClick={() => onProgress(item, step)} aria-label={m.today.increase}>
              <Plus className="h-3.5 w-3.5" />
            </button>
          </>
        )}
        {!item.done && (item.kind === "task" || item.trackingType === "pomodoro") && (
          <button
            type="button"
            className={`icon-btn rounded-full ${running ? "animate-pulse-soft text-accent" : ""}`}
            onClick={() => (running ? focus.setSheetOpen(true) : focus.start({ kind: item.kind, id: item.id, title: item.title }, item.pomodoroMinutes))}
            aria-label={running ? m.today.openTimer : m.today.startFocusOn(item.title)}
            title={running ? m.today.openTimer : m.today.focusMinutes(item.pomodoroMinutes)}
          >
            {running ? <Timer className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>
        )}
        <span className="tier">{effortLabel(m, item.effort)}</span>
      </div>
    </div>
  );
}
