"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { Pause, Play, SkipForward, Square, Target } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { HabitDot } from "@/components/TodayHub";
import { TimerRing, clock } from "@/components/focus/FocusDock";
import { useFocus, type FocusTarget } from "@/components/focus/FocusProvider";
import { habitColor } from "@/lib/palette";
import { api, type TodayState } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

const LENGTHS = [15, 25, 45, 60];

/** Focus tab: one big timer. Pick a length and (optionally) what you are working on, then go. */
export default function FocusPage() {
  const f = useFocus();
  const { m } = useI18n();
  const [minutes, setMinutes] = useState(25);
  const [target, setTarget] = useState<FocusTarget>(null);
  const [items, setItems] = useState<TodayState["queue"]>([]);

  // The timer lives on this page, so the pop-up player stays closed here.
  useEffect(() => {
    if (f.sheetOpen) f.setSheetOpen(false);
  }, [f]);

  useEffect(() => {
    api<TodayState>("/api/state")
      .then((s) => setItems(s.queue.filter((q) => !q.done)))
      .catch(() => {});
  }, []);

  const t = f.timer;
  const isBreak = t ? t.phase !== "focus" : false;
  const plannedSec = t ? t.plannedSec : minutes * 60;
  const remaining = t ? f.remaining : minutes * 60;
  const ready = !t || (t.phase === "focus" && !t.startedAt);
  const phaseLabel = !t ? m.lite.focus : t.phase === "focus" ? m.lite.focus : t.phase === "short" ? m.lite.shortBreak : m.lite.longBreak;

  return (
    <AppShell>
      <section className="card flex flex-col items-center gap-5 px-4 py-6 sm:py-8">
        <span className={`text-xs font-semibold uppercase tracking-wider ${isBreak ? "text-info" : "text-accent"}`}>{phaseLabel}</span>
        <TimerRing size={224} stroke={12} progress={t ? remaining / plannedSec : 1} phase={t?.phase ?? "focus"}>
          <span className={`font-display text-6xl font-bold tabular-nums ${isBreak ? "text-info" : "text-zinc-50"}`}>{clock(remaining)}</span>
          {t?.target && <span className="mt-2 max-w-[11rem] truncate text-sm font-medium text-zinc-400">{t.target.title}</span>}
        </TimerRing>

        {!t && (
          <div className="flex flex-wrap justify-center gap-1.5" role="radiogroup" aria-label={m.focus.length}>
            {LENGTHS.map((n) => (
              <button key={n} type="button" role="radio" aria-checked={minutes === n} className="chip-soft px-3 tabular-nums" data-on={minutes === n} onClick={() => setMinutes(n)}>
                {n}
                <span className="text-xs font-medium opacity-70">{m.common.min}</span>
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center gap-4">
          {t && (
            <button type="button" className="focus-ctl" onClick={f.stop} aria-label={m.lite.stop} title={m.lite.stop}>
              <Square className="h-5 w-5" />
            </button>
          )}
          <button
            type="button"
            className="focus-go"
            data-break={isBreak}
            onClick={() => (!t ? f.start(target, minutes) : f.running ? f.pause() : f.resume())}
            aria-label={!t ? m.lite.start : f.running ? m.lite.pause : ready ? m.lite.start : m.lite.resume}
          >
            {t && f.running ? <Pause className="h-8 w-8" /> : <Play className="h-8 w-8 translate-x-0.5" />}
          </button>
          {t && (
            <button type="button" className="focus-ctl" onClick={f.skip} aria-label={m.lite.skip} title={m.lite.skip}>
              <SkipForward className="h-5 w-5" />
            </button>
          )}
        </div>

        {f.summary && (
          <p className="text-sm text-zinc-500" title={m.lite.focusedToday}>
            <span className="font-display text-base font-bold text-zinc-200">{m.common.duration(Math.round(f.summary.seconds / 60))}</span>
            {" · "}
            {m.lite.sessions(f.summary.pomodoros)}
          </p>
        )}
      </section>

      {!t && items.length > 0 && (
        <section className="flex flex-wrap gap-2" aria-label={m.focus.length}>
          <button type="button" className="chip-soft" data-on={target === null} onClick={() => setTarget(null)}>
            <Target className="h-4 w-4" />
            {m.lite.justFocus}
          </button>
          {items.map((q) => {
            const on = target?.id === q.id;
            return (
              <button
                key={q.id}
                type="button"
                className="chip-soft max-w-full pl-1.5"
                data-on={on}
                style={{ "--hc": q.kind === "habit" ? habitColor(q) : "var(--accent)" } as CSSProperties}
                onClick={() => {
                  setTarget(on ? null : { kind: q.kind, id: q.id, title: q.title });
                  if (!on) setMinutes(q.pomodoroMinutes);
                }}
              >
                <HabitDot icon={q.icon} title={q.title} on={on} size={26} />
                <span className="truncate">{q.title}</span>
              </button>
            );
          })}
        </section>
      )}
    </AppShell>
  );
}
