"use client";

import { useEffect, useState } from "react";
import { Coffee, Maximize2, Pause, Play, SkipForward, Square } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { BREAK_OPTIONS, LONG_BREAK_OPTIONS, TargetPicker, TimerRing, clock } from "@/components/focus/FocusDock";
import { useFocus, type FocusTarget } from "@/components/focus/FocusProvider";
import { WheelPicker } from "@/components/ui/WheelPicker";
import { useI18n } from "@/lib/i18n";

const LENGTHS = [15, 25, 45, 60];

/** Focus tab: one big timer. Pick what you are working on and a length, then go. Full screen keeps the screen awake. */
export default function FocusPage() {
  const f = useFocus();
  const { m } = useI18n();
  const [minutes, setMinutes] = useState(25);
  const [target, setTarget] = useState<FocusTarget>(null);

  // The timer lives on this page, so the pop-up player stays closed here.
  useEffect(() => {
    if (f.sheetOpen) f.setSheetOpen(false);
  }, [f]);

  const t = f.timer;
  const isBreak = t ? t.phase !== "focus" : false;
  const plannedSec = t ? t.plannedSec : minutes * 60;
  const remaining = t ? f.remaining : minutes * 60;
  const ready = !t || (t.phase === "focus" && !t.startedAt);
  const phaseLabel = !t ? m.lite.focus : t.phase === "focus" ? m.lite.focus : t.phase === "short" ? m.lite.shortBreak : m.lite.longBreak;

  return (
    <AppShell>
      <section className="card relative flex flex-col items-center gap-5 px-4 py-6 sm:py-8">
        <button
          type="button"
          className="icon-btn absolute right-2 top-2"
          onClick={() => {
            if (!t) f.prepare(target, minutes);
            f.setFullscreen(true);
          }}
          aria-label={m.focus.fullscreen}
          title={m.focus.fullscreen}
        >
          <Maximize2 className="h-5 w-5" />
        </button>
        <span className={`text-xs font-semibold uppercase tracking-wider ${isBreak ? "text-info" : "text-accent"}`}>{phaseLabel}</span>
        <TimerRing size={224} stroke={12} progress={t ? remaining / plannedSec : 1} phase={t?.phase ?? "focus"}>
          <span className={`font-display text-6xl font-bold tabular-nums ${isBreak ? "text-info" : "text-zinc-50"}`}>{clock(remaining)}</span>
          {t?.target && <span className="mt-2 max-w-[11rem] truncate text-sm font-medium text-zinc-400">{t.target.title}</span>}
        </TimerRing>

        {ready && (
          <TargetPicker
            value={t ? t.target : target}
            onPick={(next, len) => {
              if (t) return f.setTarget(next, len);
              setTarget(next);
              if (len) setMinutes(len);
            }}
          />
        )}

        {ready && (
          <div className="flex flex-wrap justify-center gap-1.5" role="radiogroup" aria-label={m.focus.length}>
            {[...new Set([...LENGTHS, Math.round(plannedSec / 60)])].sort((a, b) => a - b).map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={Math.round(plannedSec / 60) === n}
                className="chip-soft px-3 tabular-nums"
                data-on={Math.round(plannedSec / 60) === n}
                onClick={() => (t ? f.setMinutes(n) : setMinutes(n))}
              >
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

        {(ready || t?.phase === "short") && (
          <BreakWheel label={m.focus.breakLength} value={f.breakMinutes} options={BREAK_OPTIONS} onChange={f.setBreakMinutes} />
        )}
        {(ready || t?.phase === "long") && (
          <BreakWheel label={m.focus.longBreakLength} value={f.longBreakMinutes} options={LONG_BREAK_OPTIONS} onChange={f.setLongBreakMinutes} />
        )}

        {f.summary && (
          <p className="text-sm text-zinc-500" title={m.lite.focusedToday}>
            <span className="font-display text-base font-bold text-zinc-200">{m.common.duration(Math.round(f.summary.seconds / 60))}</span>
            {" · "}
            {m.lite.sessions(f.summary.pomodoros)}
          </p>
        )}
      </section>

    </AppShell>
  );
}

function BreakWheel({ label, value, options, onChange }: { label: string; value: number; options: typeof BREAK_OPTIONS; onChange: (v: number) => void }) {
  const { m } = useI18n();
  return (
    <div className="flex w-full max-w-xs flex-col items-center gap-1">
      <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
        <Coffee className="h-3.5 w-3.5 text-info" aria-hidden /> {label}
      </span>
      <WheelPicker orientation="horizontal" ariaLabel={label} unit={m.common.min} className="w-full" value={value} options={options} onChange={onChange} />
    </div>
  );
}
