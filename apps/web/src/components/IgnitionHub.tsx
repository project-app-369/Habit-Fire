"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { FlameStage } from "@habit-fire/core";
import { Check, Eye, EyeOff, Flame as FlameIcon, Minus, Play, Plus, Star, Swords, Timer } from "lucide-react";
import { AppShell, ShellAction } from "./AppShell";
import { Flame } from "./Flame";
import { ItemIcon } from "./ui/IconPicker";
import { EmptyState } from "./ui/EmptyState";
import { GameArt, bossKeyFromTitle, cinderKey, journeyMapKey } from "./GameArt";
import { JourneyMap } from "./JourneyMap";
import { useToast } from "./Toasts";
import { useCelebrate } from "./celebrate/CelebrationProvider";
import { celebrationsFromResult, celebrationsFromStateChange } from "./celebrate/fromResult";
import { FOCUS_LOGGED_EVENT, useFocus } from "./focus/FocusProvider";
import { api, newKey, type CompletionResult, type ProgressResult, type QueueItem, type TodayState } from "@/lib/api";

const BUCKETS: { key: string; label: string }[] = [
  { key: "morning", label: "Morning" },
  { key: "afternoon", label: "Afternoon" },
  { key: "evening", label: "Evening" },
  { key: "anytime", label: "Anytime" },
];

const COMBO_LABEL = (n: number) => (n >= 4 ? "Unstoppable x1.5" : n >= 2 ? "Hot Streak x1.25" : null);

export function IgnitionHub() {
  const [state, setState] = useState<TodayState | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [floaters, setFloaters] = useState<{ id: number; itemId: string; text: string }[]>([]);
  const [quickTitle, setQuickTitle] = useState("");
  const toast = useToast();
  const playCelebration = useCelebrate();
  const stateRef = useRef<TodayState | null>(null);
  // Set while a completion is in flight so the following reload can spot a perfect day or streak milestone.
  const watchChange = useRef(false);

  const load = useCallback(async () => {
    try {
      const next = await api<TodayState>("/api/state");
      if (watchChange.current) {
        watchChange.current = false;
        celebrationsFromStateChange(stateRef.current, next).forEach(playCelebration);
      }
      stateRef.current = next;
      setState(next);
    } catch (err) {
      toast("error", (err as Error).message);
    }
  }, [toast, playCelebration]);

  useEffect(() => {
    void load();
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
    setFloaters((f) => [...f, { id, itemId, text: `+${res.xpAwarded} XP · +${res.sparksAwarded} ✦` }]);
    setTimeout(() => setFloaters((f) => f.filter((x) => x.id !== id)), 1400);
    if (res.comboMultiplier > 1) toast("xp", res.comboMultiplier >= 1.5 ? "Unstoppable! x1.5 combo" : "Hot Streak! x1.25 combo");
    for (const q of res.questsCompleted) toast("quest", `Quest complete: ${q.title} (+${q.rewardXp} XP)`);
    for (const a of res.achievementsUnlocked) toast("achievement", `Achievement: ${a.name} (+${a.rewardSparks} ✦)`);
    celebrationsFromResult(res).forEach(playCelebration);
    watchChange.current = true;
  }

  async function toggle(item: QueueItem, stoke = false) {
    if (busyId) return;
    setBusyId(item.id);
    try {
      if (item.done) {
        await api("/api/completions", { method: "DELETE", body: { entityType: item.kind, entityId: item.id } });
      } else {
        const res = await api<CompletionResult>("/api/completions", {
          body: { entityType: item.kind, entityId: item.id, idempotencyKey: newKey(), isStokeFallback: stoke },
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
      const res = await api<ProgressResult>(`/api/habits/${item.id}/progress`, { body: { delta } });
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

  async function toggleMinimalist() {
    if (!state) return;
    const minimalistMode = !state.user.minimalistMode;
    setState({ ...state, user: { ...state.user, minimalistMode } });
    await api("/api/settings", { method: "PATCH", body: { minimalistMode } }).catch(() => {});
  }

  if (!state) {
    return (
      <AppShell>
        <div className="skeleton h-40" />
        <div className="skeleton h-64" />
      </AppShell>
    );
  }

  const minimal = state.user.minimalistMode;
  const { flame, profile } = state;
  const combo = COMBO_LABEL(state.comboCount);
  const habitsByBucket = BUCKETS.map((b) => ({
    ...b,
    items: state.queue.filter((q) => q.kind === "habit" && q.timeBucket === b.key),
  })).filter((b) => b.items.length > 0);
  const taskItems = state.queue.filter((q) => q.kind === "task");
  const bossQuest = state.quests.find((q) => q.questType === "weekly_boss");
  const bossKey = bossQuest ? bossKeyFromTitle(bossQuest.title) : undefined;
  const companion = cinderKey(profile.flameSkin.key);

  return (
    <AppShell
      actions={
        <ShellAction onClick={toggleMinimalist}>
          {minimal ? <Eye /> : <EyeOff />}
          {minimal ? "RPG HUD" : "Minimal"}
        </ShellAction>
      }
    >
      <div className={minimal ? "contents" : "grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start"}>
      {minimal ? (
        <section className="card flex items-center justify-between p-4 text-sm text-zinc-300">
          <span>
            {flame.completedCount} / {flame.dueCount} done
          </span>
          <span>{state.streakIncludingToday} day streak</span>
        </section>
      ) : (
        <section className="card grid grid-cols-[auto_1fr] gap-4 p-4 sm:gap-5 sm:p-5 lg:col-start-2 lg:row-start-1">
          <div className="relative h-[104px] w-[104px] self-center">
            <div className="absolute inset-x-2 bottom-0 h-6 rounded-full bg-ember/20 blur-lg" aria-hidden />
            <GameArt name={companion} size={104} className="relative" priority alt={`${profile.flameSkin.name} companion`} />
            <div className="absolute -bottom-1 -right-2 rounded-full border border-slag bg-zinc-800/90 p-0.5">
              <Flame stage={flame.stage as FlameStage} skin={profile.flameSkin.key} size={40} />
            </div>
          </div>
          <div className="flex flex-col justify-center gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <p className="meta">Flame stage</p>
                <p className={`font-display text-xl font-bold ${flame.stage === "inferno" ? "text-inferno" : "text-ember"}`}>{flame.label}</p>
              </div>
              <p className="text-xs text-zinc-400">
                {flame.completedCount}/{flame.dueCount} · {Math.round(flame.ratio * 100)}% ignited
                {flame.xpMultiplier > 1 && <span className="ml-1 text-gold">· XP x{flame.xpMultiplier}</span>}
              </p>
            </div>
            <div>
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span className="flex items-center gap-1 font-semibold text-zinc-200">
                  <GameArt name="item_xp_crystal" size={18} /> LVL {profile.level.level}
                </span>
                <span>
                  {profile.level.currentLevelXp} / {profile.level.nextLevelXp} XP
                </span>
              </div>
              <div className="meter meter-lg mt-1.5">
                <div
                  className="bar-fill meter-fill"
                  style={{ width: `${Math.round(profile.level.progress * 100)}%` }}
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-4 text-sm">
              <Stat icon={<FlameIcon className="h-4 w-4 text-ember" />} label="Streak" value={`${state.streakIncludingToday}d`} />
              <Stat icon={<GameArt name="item_spark" size={22} />} label="Sparks" value={profile.sparksBalance} />
              <Stat icon={<GameArt name="item_streak_shield" size={22} />} label="Shields" value={profile.streakShields} />
              {combo && <span className="animate-pop rounded bg-gold/10 px-2 py-0.5 text-xs font-bold text-gold">{combo}</span>}
            </div>
          </div>
        </section>
      )}

      {!minimal && (
        <JourneyMap
          mapKey={journeyMapKey(bossKey, profile.level.level)}
          heroKey={companion}
          bossKey={bossKey}
          progress={bossQuest ? bossQuest.progressCount / bossQuest.targetCount : flame.ratio}
          defeated={bossQuest?.completed}
          title={bossQuest ? bossQuest.title.replace(/^Weekly Boss:\s*/, "") : "Today's road"}
          subtitle={bossQuest ? (bossQuest.completed ? "Defeated!" : `${bossQuest.progressCount}/${bossQuest.targetCount} HP struck`) : `${flame.completedCount}/${flame.dueCount} done`}
          className="lg:col-start-1 lg:row-span-2 lg:row-start-1"
        />
      )}

      {!minimal && state.quests.length > 0 && (
        <section className="card flex flex-col gap-3 p-4 lg:col-start-2 lg:row-start-2">
          <h2 className="eyebrow">
            <Swords className="h-3.5 w-3.5" /> Quests
          </h2>
          {state.quests.map((q) => (
            <div key={q.id} className={`flex items-center gap-3 ${q.completed ? "opacity-60" : ""}`}>
              <GameArt
                name={q.questType === "weekly_boss" ? (bossKeyFromTitle(q.title) ?? "item_boss_skull") : q.completed ? "item_trophy" : "item_quest_scroll"}
                size={q.questType === "weekly_boss" ? 44 : 36}
                className="shrink-0"
              />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className={q.questType === "weekly_boss" ? "font-semibold text-ember" : "text-zinc-200"}>
                  {q.completed && <Check className="mr-1 inline h-3.5 w-3.5 text-gold" />}
                  {q.title}
                </span>
                <span className="shrink-0 text-xs text-zinc-500">
                  {q.progressCount}/{q.targetCount} · +{q.rewardXp} XP
                </span>
              </div>
              <div className={`meter ${q.questType === "weekly_boss" ? "meter-boss" : ""}`}>
                <div
                  className="bar-fill meter-fill"
                  style={{ width: `${(q.progressCount / q.targetCount) * 100}%` }}
                />
              </div>
              </div>
            </div>
          ))}
        </section>
      )}

      </div>

      {state.queue.length === 0 && (
        <EmptyState art={companion} title="Nothing planned today">
          Add a habit on the Habits tab, or a task below.
        </EmptyState>
      )}

      {/* Time-of-day groups sit side by side on wide screens instead of leaving half rows empty. */}
      <div className="grid items-start gap-x-4 gap-y-5 lg:grid-cols-2">
      {habitsByBucket.map((bucket) => (
        <section key={bucket.key} className="stagger flex flex-col gap-2">
          <h2 className="eyebrow">{bucket.label}</h2>
          <div className="grid gap-2">
            {bucket.items.map((item) => (
              <QueueRow key={item.id} item={item} minimal={minimal} busy={busyId === item.id} floater={floaters.find((f) => f.itemId === item.id)?.text} onToggle={toggle} onProgress={progress} />
            ))}
          </div>
        </section>
      ))}
      </div>

      <section className="stagger flex flex-col gap-2">
        <h2 className="eyebrow">Tasks</h2>
        {taskItems.length > 0 && (
          <div className="grid gap-2 lg:grid-cols-2">
            {taskItems.map((item) => (
              <QueueRow key={item.id} item={item} minimal={minimal} busy={busyId === item.id} floater={floaters.find((f) => f.itemId === item.id)?.text} onToggle={toggle} onProgress={progress} />
            ))}
          </div>
        )}
        <form onSubmit={quickAdd} className="flex gap-2 lg:max-w-[calc(50%-0.25rem)]">
          <input className="input" placeholder="Add a task for today…" value={quickTitle} onChange={(e) => setQuickTitle(e.target.value)} maxLength={200} />
          <button className="btn btn-ghost" aria-label="Add task">
            <Plus className="h-4 w-4" />
          </button>
        </form>
        {state.inboxCount > 0 && (
          <a href="/tasks" className="text-xs text-zinc-500 hover:text-zinc-300">
            {state.inboxCount} task{state.inboxCount > 1 ? "s" : ""} waiting in your inbox →
          </a>
        )}
      </section>
    </AppShell>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string | number }) {
  return (
    <span className="flex items-center gap-1.5" title={label}>
      {icon}
      <span className="stat-value text-base">{value}</span>
      <span className="text-xs text-zinc-500">{label}</span>
    </span>
  );
}

function QueueRow({
  item,
  minimal,
  busy,
  floater,
  onToggle,
  onProgress,
}: {
  item: QueueItem;
  minimal: boolean;
  busy: boolean;
  floater?: string;
  onToggle: (item: QueueItem, stoke?: boolean) => void;
  onProgress: (item: QueueItem, delta: number) => void;
}) {
  const focus = useFocus();
  const running = focus.timer?.target?.id === item.id;
  const measured = item.kind === "habit" && item.trackingType !== "binary";
  const unit = item.trackingType === "duration" ? "min" : "";
  const step = item.trackingType === "duration" ? 5 : 1;

  return (
    <div
      className={`card lift relative flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-2.5 sm:px-4 sm:py-3 ${
        item.done ? "text-zinc-500 opacity-70" : "text-zinc-100"
      } ${running ? "card-active" : ""}`}
    >
      {floater && <span className="animate-float-up pointer-events-none absolute right-4 top-0 text-sm font-bold text-gold">{floater}</span>}
      <button
        type="button"
        onClick={() => onToggle(item)}
        disabled={busy}
        className="flex min-w-0 flex-1 basis-0 items-center gap-3 text-left"
        aria-label={item.done ? `Undo ${item.title}` : `Complete ${item.title}`}
      >
        <span
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors duration-200 ${
            item.done ? "animate-check border-ember bg-ember text-black" : "border-zinc-600 bg-obsidian"
          }`}
        >
          {item.done && <Check className="h-3.5 w-3.5 stroke-[3]" />}
        </span>
        {!minimal && <ItemIcon icon={item.icon} className="text-xl" />}
        <span className="min-w-0">
          <span className={`block truncate text-sm font-medium transition-colors duration-300 ${item.done ? "line-through" : ""}`}>
            {item.isMit && <Star className="mr-1 inline h-3.5 w-3.5 fill-gold text-gold" />}
            {item.title}
          </span>
          <span className="block meta">
            {item.attribute}
            {item.kind === "habit" && item.habitStreak > 0 && ` · ${item.habitStreak}d streak`}
            {item.stoked && " · stoked"}
            {item.done && item.xpAwarded != null && !minimal && ` · +${item.xpAwarded} XP`}
          </span>
          {measured && (
            <span className="meter mt-1.5 w-40 max-w-full">
              <span
                className="bar-fill meter-fill"
                style={{ width: `${Math.min(100, (item.progressValue / item.targetValue) * 100)}%` }}
              />
            </span>
          )}
        </span>
      </button>

      <div className={`flex shrink-0 items-center gap-1.5 ${measured && !item.done ? "w-full justify-end sm:w-auto" : ""}`}>
        {measured && !item.done && (
          <>
            <button type="button" className="btn btn-ghost px-2 py-1" disabled={busy || item.progressValue <= 0} onClick={() => onProgress(item, -step)} aria-label="Decrease">
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="w-16 text-center text-xs text-zinc-400">
              {item.progressValue}/{item.targetValue}
              {unit}
            </span>
            <button type="button" className="btn btn-ghost px-2 py-1" disabled={busy} onClick={() => onProgress(item, step)} aria-label="Increase">
              <Plus className="h-3.5 w-3.5" />
            </button>
          </>
        )}
        {item.kind === "habit" && item.stokeValue != null && !item.done && (
          <button
            type="button"
            className="btn btn-ghost px-2 py-1 text-[11px]"
            disabled={busy}
            onClick={() => onToggle(item, true)}
            title={`Do the small version (${item.stokeValue}${unit}) for half reward and keep the streak`}
          >
            Stoke
          </button>
        )}
        {!item.done && (
          <button
            type="button"
            className={`icon-btn rounded-full ${running ? "animate-glow text-ember" : ""}`}
            onClick={() => (running ? focus.setSheetOpen(true) : focus.start({ kind: item.kind, id: item.id, title: item.title }, item.pomodoroMinutes))}
            aria-label={running ? "Open timer" : `Start focus on ${item.title}`}
            title={running ? "Open timer" : `Focus ${item.pomodoroMinutes} min`}
          >
            {running ? <Timer className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>
        )}
        {!minimal && (
          <span className="tier">{item.tier}</span>
        )}
      </div>
    </div>
  );
}
