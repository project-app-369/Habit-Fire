"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import Link from "next/link";
import { Check, Flame, Play, Plus, Smile, Timer, Zap } from "lucide-react";
import { stageName, type LoopStage } from "@habit-fire/core";
import { AppShell } from "./AppShell";
import { TodayJourney, stageIndex } from "./lite/JourneyLoop";
import { ColdStoneCard } from "./ColdStoneCard";
import { ReasonCard } from "./chapters/ReasonCard";
import { MoodCheckIn, MoodFace } from "./lite/Mood";
import { useToast } from "./Toasts";
import { FOCUS_LOGGED_EVENT, useFocus } from "./focus/FocusProvider";
import { prefersReducedMotion } from "./motion";
import { habitColor, habitTitleColor, taskHue } from "@/lib/palette";
import { api, newKey, type CompletionResult, type Project, type QueueItem, type TodayState } from "@/lib/api";
import { usePeek } from "@/lib/usePeek";
import { useDataChanged } from "@/lib/dataEvents";
import { useI18n } from "@/lib/i18n";
import { ItemIcon } from "@/components/ui/IconPicker";
import { useDailyQuote } from "@/lib/quote";
import { keepOrder } from "@/lib/stableOrder";
import { useChapterMetCelebration, useRewardFeedback } from "./celebrate/useRewardFeedback";

/**
 * Today, focus edition: how many days you kept going, today's habits as colour tiles, today's
 * tasks, where you are on the Journey, your XP and level, and a one-tap mood check-in. Few words;
 * icons, numbers and colour do the talking. XP is paid by the server on every completion
 * (services/completions.ts), the same rules as the full edition.
 */
export function TodayHub() {
  const [state, setState] = useState<TodayState | null>(null);
  const [mood, setMood] = useState<number | null>(null);
  const [moodOpen, setMoodOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [quickTitle, setQuickTitle] = useState("");
  const toast = useToast();
  const announce = useRewardFeedback();
  const { m, fmt } = useI18n();
  const quote = useDailyQuote(state?.today);
  const lastStage = useRef<LoopStage | null>(null);
  const lastXp = useRef<number | null>(null);
  /** XP earned by the last check-in, shown briefly as a "+N" rising off the XP number. */
  const [xpGain, setXpGain] = useState<{ n: number; key: number } | null>(null);
  /** Order the habits and tasks were first shown in: a tick changes an item's look, never its place. */
  const order = useRef(new Map<string, number>());

  const load = useCallback(async () => {
    try {
      const next = await api<TodayState>("/api/state");
      // A check-in that moves the Journey to its next stage gets a short note.
      const stage = next.loop.stage as LoopStage;
      if (lastStage.current && stageIndex(stage) > stageIndex(lastStage.current)) toast("achievement", m.lite.journey.reached(stageName(m, stage)));
      lastStage.current = stage;
      const xp = next.profile.totalXp;
      if (lastXp.current != null && xp > lastXp.current) setXpGain({ n: xp - lastXp.current, key: Date.now() });
      lastXp.current = xp;
      setState({ ...next, queue: keepOrder(order.current, next.queue) });
    } catch (err) {
      toast("error", (err as Error).message);
    }
  }, [toast, m]);

  // Paint last visit's state straight away; load() below swaps in the fresh one.
  usePeek<TodayState>("/api/state", (cached) => {
    setState((cur) => cur ?? { ...cached, queue: keepOrder(order.current, cached.queue) });
    lastStage.current ??= cached.loop.stage as LoopStage;
    lastXp.current ??= cached.profile.totalXp;
  });
  const [projects, setProjects] = useState<Project[]>([]);
  usePeek<{ projects: Project[] }>("/api/projects", (r) => setProjects((cur) => (cur.length ? cur : r.projects)));
  usePeek<{ mood: number | null }>("/api/mood", (r) => setMood((cur) => cur ?? r.mood));

  // Sync or pull-to-refresh changed the data: re-read in place (same objects for unchanged items).
  useDataChanged(() => void load());

  useEffect(() => {
    void load();
    api<{ projects: Project[] }>("/api/projects")
      .then((r) => setProjects(r.projects))
      .catch(() => {});
    api<{ mood: number | null }>("/api/mood")
      .then((r) => setMood(r.mood))
      .catch(() => {});
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    window.addEventListener(FOCUS_LOGGED_EVENT, onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener(FOCUS_LOGGED_EVENT, onFocus);
    };
  }, [load]);

  // A chapter whose criteria are all met (also when it happened off this screen) gets its confetti once.
  useChapterMetCelebration(state?.loop.chapter);

  async function run(item: QueueItem, action: () => Promise<unknown>) {
    if (busyId) return;
    setBusyId(item.id);
    if (!prefersReducedMotion()) navigator.vibrate?.(8);
    try {
      const res = await action();
      // Badges, a chapter whose criteria are now met, the day's streak boost: the completion result says.
      const done = (res && typeof res === "object" && "completion" in res ? (res as { completion: unknown }).completion : res) as CompletionResult | null;
      announce(done && typeof done === "object" && "xpAwarded" in done ? done : null, state?.today);
      await load();
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  const toggle = (item: QueueItem) =>
    run(item, () =>
      item.done
        ? api("/api/completions", { method: "DELETE", body: { entityType: item.kind, entityId: item.id } })
        : api("/api/completions", { body: { entityType: item.kind, entityId: item.id, idempotencyKey: newKey() } }),
    );

  /** Counter / pomodoro habits: a tap adds one until the target is reached; a tap on a done one undoes it. */
  const tapHabit = (item: QueueItem) => {
    if (item.trackingType === "binary" || item.done) return toggle(item);
    return run(item, () => api(`/api/habits/${item.id}/progress`, { body: { delta: 1 } }));
  };

  async function pickMood(next: number) {
    setMood(next);
    setMoodOpen(false);
    try {
      await api("/api/mood", { body: { mood: next } });
    } catch (err) {
      toast("error", (err as Error).message);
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

  const moodButton = (
    <button type="button" className="mood-trigger" onClick={() => setMoodOpen(true)} aria-label={m.lite.moodOpen} title={m.lite.moodOpen}>
      {mood ? <MoodFace mood={mood} size={40} /> : <Smile className="h-6 w-6" strokeWidth={2.2} />}
    </button>
  );

  if (!state) {
    return (
      <AppShell actions={moodButton}>
        <div className="skeleton h-28" />
        <div className="skeleton h-16" />
        <div className="skeleton h-40" />
        <div className="skeleton h-40" />
      </AppShell>
    );
  }

  const habits = state.queue.filter((q) => q.kind === "habit");
  const tasks = state.queue.filter((q) => q.kind === "task");
  const doneCount = state.queue.filter((q) => q.done).length;
  const lvl = state.profile.level;

  return (
    <AppShell title={<span className="capitalize">{fmt.weekdayDate(state.today)}</span>} actions={moodButton}>
      <section className="card today-stats p-4 sm:p-5">
        {/* Streak, done and XP always share one line, from 340px phones to desktop; sizes follow the card width. */}
        <div className="today-stats-row">
          <div className="today-stats-nums">
          <div className="today-stat" title={m.lite.keptGoing}>
            <span className="today-stat-icon bg-[color-mix(in_srgb,#ff8a3d_14%,var(--paper))] text-[#ff8a3d]">
              <Flame strokeWidth={2.4} />
            </span>
            <span className="today-stat-value">{state.streakIncludingToday}</span>
          </div>
          <div className="today-stat-sep" aria-hidden />
          <div className="today-stat" title={m.lite.doneToday(doneCount, state.queue.length)}>
            <span className="today-stat-icon bg-[color-mix(in_srgb,var(--accent)_12%,var(--paper))] text-accent">
              <Check strokeWidth={2.6} />
            </span>
            <span className="today-stat-value">
              {doneCount}
              <span className="today-stat-unit">/{state.queue.length}</span>
            </span>
          </div>
          <div className="today-stat-sep" aria-hidden />
          <div className="today-stat relative" title={m.lite.xpTotal}>
            <span className="today-stat-icon today-xp-chip">
              <Zap strokeWidth={2.4} />
            </span>
            <span className="today-stat-value">
              {fmt.number(state.profile.totalXp)}
              <span className="today-stat-unit ml-[0.2em]">XP</span>
            </span>
            {xpGain && (
              <span key={xpGain.key} className="today-xp-gain" aria-live="polite" onAnimationEnd={() => setXpGain(null)}>
                {m.common.plusXp(xpGain.n)}
              </span>
            )}
          </div>
          </div>
          {/* Level meter: the rest of the line on wide cards, its own thin line under the numbers on phones. */}
          <div className="today-level" title={m.lite.xpLevel(lvl.currentLevelXp, lvl.nextLevelXp)}>
            <div className="flex items-baseline justify-between gap-2 text-xs text-zinc-400">
              <span className="font-semibold text-zinc-200">{m.common.level(lvl.level)}</span>
              <span className="truncate tabular-nums">
                {fmt.number(lvl.currentLevelXp)} / {fmt.number(lvl.nextLevelXp)}
              </span>
            </div>
            <div
              className="meter mt-1.5"
              role="progressbar"
              aria-label={m.common.level(lvl.level)}
              aria-valuemin={0}
              aria-valuemax={lvl.nextLevelXp}
              aria-valuenow={lvl.currentLevelXp}
            >
              <div className="meter-fill today-xp-fill" style={{ width: `${Math.round(lvl.progress * 100)}%` }} />
            </div>
          </div>
        </div>
        {state.xpBoost && (
          <p className="xp-boost" title={state.xpBoost.kind === "week" ? m.rewards.boostWeekHint(state.xpBoost.days) : m.rewards.boostMonthHint(state.xpBoost.days)}>
            <Zap strokeWidth={2.6} />
            {state.xpBoost.kind === "week" ? m.rewards.boostWeek : m.rewards.boostMonth}
          </p>
        )}
      </section>
      {/* Today's line, set large so it reads at a glance. */}
      <blockquote className="motto-hero">{quote}</blockquote>

      {habits.length > 0 && (
        <section className="flex flex-col gap-2.5" aria-label={m.lite.habits}>
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
            {habits.map((item) => (
              <HabitTile key={item.id} item={item} busy={busyId === item.id} onTap={tapHabit} />
            ))}
          </div>
        </section>
      )}

      {/* Laptops and up: journey and tasks side by side so the row uses the full width. */}
      <div className="grid items-start gap-4 sm:gap-5 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
          {state.loop.reason && <ReasonCard reason={state.loop.reason} />}
          <TodayJourney loop={state.loop} quote={quote} onChanged={load} />
          <ColdStoneCard hideWhenWarm refreshKey={state.queue.filter((q) => q.done).length} />
        </div>

        <section className="card flex min-w-0 flex-col p-2 sm:p-3" aria-label={m.lite.tasks}>
          {tasks.map((item) => (
            <TaskRow key={item.id} item={item} projectColor={projects.find((p) => p.id === item.projectId)?.colorHex} busy={busyId === item.id} onToggle={toggle} />
          ))}
          <form onSubmit={quickAdd} className="flex items-center gap-3 px-2 py-1.5">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center text-zinc-500">
              <Plus className="h-5 w-5" />
            </span>
            <input
              className="min-h-10 w-full bg-transparent text-[1rem] text-zinc-100 outline-none placeholder:text-zinc-500 sm:text-sm"
              placeholder={m.lite.addTask}
              aria-label={m.lite.addTask}
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              maxLength={200}
            />
          </form>
        </section>
      </div>

      <MoodCheckIn open={moodOpen} current={mood} quote={quote} onPick={pickMood} onClose={() => setMoodOpen(false)} />
    </AppShell>
  );
}

/** Round icon in the habit's colour. Filled once done; measured habits get a progress ring. */
export function HabitDot({
  icon,
  title,
  on,
  size = 52,
  progress,
}: {
  icon?: string | null;
  title: string;
  on: boolean;
  size?: number;
  progress?: number;
}) {
  const r = size / 2 + 3;
  const c = 2 * Math.PI * r;
  return (
    <span className="relative inline-flex shrink-0" style={{ width: size, height: size }}>
      <span className="habit-dot h-full w-full" data-on={on} style={{ fontSize: icon ? size * 0.46 : size * 0.4 }}>
        {icon ? <ItemIcon icon={icon} tone="currentColor" /> : Array.from(title.trim())[0]?.toLocaleUpperCase()}
      </span>
      {progress !== undefined && !on && (
        <svg className="pointer-events-none absolute -rotate-90" style={{ inset: -5 }} width={size + 10} height={size + 10} aria-hidden>
          <circle
            cx={size / 2 + 5}
            cy={size / 2 + 5}
            r={r}
            fill="none"
            stroke="var(--hc)"
            strokeWidth={3}
            strokeLinecap="round"
            strokeDasharray={`${c * Math.min(1, progress)} ${c}`}
            style={{ transition: "stroke-dasharray var(--dur-emphasis) var(--ease-out)" }}
          />
        </svg>
      )}
    </span>
  );
}

function HabitTile({ item, busy, onTap }: { item: QueueItem; busy: boolean; onTap: (item: QueueItem) => void }) {
  const { m } = useI18n();
  const measured = item.trackingType !== "binary";
  const color = habitColor(item);
  return (
    <button
      type="button"
      className="item-in habit-tile"
      data-done={item.done}
      disabled={busy}
      onClick={() => onTap(item)}
      style={{ "--hc": color } as CSSProperties}
      aria-pressed={item.done}
      aria-label={item.done ? m.today.undoItem(item.title) : m.today.completeItem(item.title)}
    >
      <HabitDot icon={item.icon} title={item.title} on={item.done} progress={measured ? item.progressValue / item.targetValue : undefined} />
      <span className="line-clamp-2 min-h-[2.5em] text-[13px] font-semibold leading-tight" style={{ color: habitTitleColor(item) }}>{item.title}</span>
      <span className="flex h-4 items-center gap-1 text-[11px] font-semibold tabular-nums" style={{ color: "var(--hc-ink)" }}>
        {measured && !item.done ? (
          `${item.progressValue}/${item.targetValue}${item.trackingType === "pomodoro" ? " ×" : item.unit ? ` ${item.unit}` : ""}`
        ) : item.habitStreak > 0 ? (
          <>
            <Flame className="h-3 w-3" strokeWidth={2.6} />
            {item.habitStreak}
          </>
        ) : null}
      </span>
    </button>
  );
}

function TaskRow({ item, busy, onToggle, projectColor }: { item: QueueItem; busy: boolean; projectColor?: string; onToggle: (item: QueueItem) => void }) {
  const focus = useFocus();
  const { m } = useI18n();
  const running = focus.timer?.target?.id === item.id;
  return (
    <div className={`item-in flex items-center gap-3 rounded-xl px-2 py-1.5 ${item.done ? "opacity-55" : ""}`}>
      <button
        type="button"
        className="check-round"
        data-on={item.done}
        disabled={busy}
        onClick={() => onToggle(item)}
        aria-label={item.done ? m.today.undoItem(item.title) : m.today.completeItem(item.title)}
      >
        {item.done && <Check className="h-3.5 w-3.5" strokeWidth={3.2} />}
      </button>
      <span className={`min-w-0 flex-1 truncate py-2 text-[15px] text-zinc-100 sm:text-sm ${item.done ? "line-through" : ""}`} style={{ color: item.done ? undefined : taskHue(item, projectColor) }}>
        {item.icon && <ItemIcon icon={item.icon} className="mr-1.5" />}
        {item.title}
      </span>
      {!item.done && (item.kind === "task" || item.trackingType === "pomodoro") && (
        <button
          type="button"
          className={`stepper-btn ${running ? "text-accent" : ""}`}
          onClick={() => (running ? focus.setSheetOpen(true) : focus.start({ kind: item.kind, id: item.id, title: item.title }, item.pomodoroMinutes))}
          aria-label={running ? m.today.openTimer : m.today.startFocusOn(item.title)}
          title={m.today.focusMinutes(item.pomodoroMinutes)}
        >
          {running ? <Timer className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </button>
      )}
    </div>
  );
}
