"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { Check, Flame, Zap } from "lucide-react";
import { api, newKey, type QueueItem, type TodayState } from "@/lib/api";
import { habitColor } from "@/lib/palette";
import { useDataChanged } from "@/lib/dataEvents";
import { usePeek } from "@/lib/usePeek";
import { useI18n } from "@/lib/i18n";
import { useToast } from "./Toasts";
import { HabitDot } from "./TodayHub";

/**
 * Compact "widget" view of Today for a home-screen shortcut or a small window: a progress ring with
 * done/total, streak, XP and level, then today's habits and tasks as tap targets. No header or tab bar.
 * It reads the same local database as the app, so it only works in the browser/PWA that holds the data.
 */
export function WidgetView() {
  const [state, setState] = useState<TodayState | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const toast = useToast();
  const { m, fmt } = useI18n();

  const load = useCallback(async () => {
    try {
      setState(await api<TodayState>("/api/state"));
    } catch (err) {
      toast("error", (err as Error).message);
    }
  }, [toast]);

  usePeek<TodayState>("/api/state", (cached) => setState((cur) => cur ?? cached));
  useDataChanged(() => void load());
  useEffect(() => {
    void load();
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [load]);

  async function tap(item: QueueItem) {
    if (busyId) return;
    setBusyId(item.id);
    try {
      if (item.done) await api("/api/completions", { method: "DELETE", body: { entityType: item.kind, entityId: item.id } });
      else if (item.kind === "habit" && item.trackingType !== "binary") await api(`/api/habits/${item.id}/progress`, { body: { delta: 1 } });
      else await api("/api/completions", { body: { entityType: item.kind, entityId: item.id, idempotencyKey: newKey() } });
      await load();
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  if (!state) return <main className="widget"><div className="skeleton h-40" /></main>;

  const total = state.queue.length;
  const done = state.queue.filter((q) => q.done).length;
  const habits = state.queue.filter((q) => q.kind === "habit");
  const tasks = state.queue.filter((q) => q.kind === "task");
  const lvl = state.profile.level;
  const R = 34;
  const C = 2 * Math.PI * R;
  const pct = total ? done / total : 0;

  return (
    <main className="widget">
      <section className="card widget-head">
        <div className="widget-ring" title={m.lite.doneToday(done, total)}>
          <svg viewBox="0 0 80 80" width="84" height="84" aria-hidden>
            <circle cx="40" cy="40" r={R} fill="none" stroke="var(--line, rgba(127,127,127,.25))" strokeWidth="7" />
            <circle
              cx="40" cy="40" r={R} fill="none" stroke="var(--accent)" strokeWidth="7" strokeLinecap="round"
              strokeDasharray={`${C * pct} ${C}`} transform="rotate(-90 40 40)"
              style={{ transition: "stroke-dasharray var(--dur-emphasis) var(--ease-out)" }}
            />
          </svg>
          <span className="widget-ring-num">{done}<span className="today-stat-unit">/{total}</span></span>
        </div>
        <div className="widget-stats">
          <span className="widget-stat" title={m.lite.keptGoing}><Flame className="h-4 w-4 text-[#ff8a3d]" strokeWidth={2.4} />{state.streakIncludingToday}</span>
          <span className="widget-stat" title={m.lite.xpTotal}><Zap className="h-4 w-4 text-accent" strokeWidth={2.4} />{fmt.number(state.profile.totalXp)} XP</span>
          <span className="text-xs text-zinc-400">{m.common.level(lvl.level)} · {fmt.number(lvl.currentLevelXp)} / {fmt.number(lvl.nextLevelXp)}</span>
          <div className="meter" role="progressbar" aria-valuemin={0} aria-valuemax={lvl.nextLevelXp} aria-valuenow={lvl.currentLevelXp} aria-label={m.common.level(lvl.level)}>
            <div className="meter-fill today-xp-fill" style={{ width: `${Math.round(lvl.progress * 100)}%` }} />
          </div>
        </div>
      </section>

      {habits.length > 0 && (
        <section className="widget-habits" aria-label={m.lite.habits}>
          {habits.map((h) => (
            <button
              key={h.id}
              type="button"
              className="widget-habit"
              style={{ "--hc": habitColor(h) } as CSSProperties}
              disabled={busyId === h.id}
              aria-pressed={h.done}
              aria-label={h.done ? m.today.undoItem(h.title) : m.today.completeItem(h.title)}
              title={h.title}
              onClick={() => tap(h)}
            >
              <HabitDot icon={h.icon} title={h.title} on={h.done} size={44} progress={h.trackingType !== "binary" ? h.progressValue / h.targetValue : undefined} />
            </button>
          ))}
        </section>
      )}

      {tasks.length > 0 && (
        <section className="card flex flex-col p-1.5" aria-label={m.lite.tasks}>
          {tasks.map((t) => (
            <button key={t.id} type="button" className={`widget-task ${t.done ? "opacity-55" : ""}`} disabled={busyId === t.id} onClick={() => tap(t)}
              aria-label={t.done ? m.today.undoItem(t.title) : m.today.completeItem(t.title)}>
              <span className="check-round" data-on={t.done}>{t.done && <Check className="h-3.5 w-3.5" strokeWidth={3.2} />}</span>
              <span className={`min-w-0 flex-1 truncate text-left text-sm ${t.done ? "line-through" : ""}`}>{t.title}</span>
            </button>
          ))}
        </section>
      )}

      <Link href="/" className="widget-open">{m.lite.nav.today}</Link>
    </main>
  );
}
