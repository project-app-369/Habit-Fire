"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { History, Maximize2, Pause, Play, SkipForward, Square, Trophy } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { TargetPicker, TimerRing, clock } from "@/components/focus/FocusDock";
import { TimerLengths } from "@/components/focus/PomodoroLengths";
import { FocusNotifyNote, FocusToggles } from "@/components/focus/FocusToggles";
import { FocusEffectFrame } from "@/components/focus/effects/FocusEffect";
import { getFocusPrefs } from "@/lib/focusPrefs";
import { useFocus, type FocusTarget } from "@/components/focus/FocusProvider";
import { useI18n } from "@/lib/i18n";
import { FocusMusicButton } from "@/components/focus/FocusMusic";
import { CountUpSwitch } from "@/components/focus/CountUpSwitch";
import { RoundDots } from "@/components/focus/RoundDots";

/** Focus tab: one big timer. Pick what you are working on and a length, then go. Full screen keeps the screen awake. */
export default function FocusPage() {
  const f = useFocus();
  const { m } = useI18n();
  // Read after mount: the saved length lives in this browser, so the server render uses the default.
  const [minutes, setMinutes] = useState(25);
  useEffect(() => setMinutes(getFocusPrefs().focusMinutes), []);
  const [target, setTarget] = useState<FocusTarget>(null);

  // The timer lives on this page, so the pop-up player stays closed here.
  useEffect(() => {
    if (f.sheetOpen) f.setSheetOpen(false);
  }, [f]);

  const t = f.timer;
  const isBreak = t ? t.phase !== "focus" : false;
  const plannedSec = t ? t.plannedSec : minutes * 60;
  const remaining = t ? f.remaining : f.countUp ? 0 : minutes * 60;
  const ready = !t || (t.phase === "focus" && !t.startedAt);
  const phaseLabel = isBreak ? (t!.phase === "short" ? m.lite.shortBreak : m.lite.longBreak) : f.countUp ? m.countUp.phase : m.lite.focus;

  return (
    <AppShell>
      <section className="card relative flex flex-col items-center gap-5 px-4 py-6 sm:py-8">
        <div className="-mt-3 flex w-full items-center justify-between gap-2 sm:-mt-5">
          <span className={`pl-1 text-xs font-semibold uppercase tracking-wider ${isBreak ? "text-info" : "text-accent"}`}>{phaseLabel}</span>
          <FocusToggles hasTimer={!!t}>
          <FocusMusicButton />
          <button
            type="button"
            className="focus-icon"
            onClick={() => {
              if (!t) f.prepare(target, minutes);
              f.setFullscreen(true);
            }}
            aria-label={m.focus.fullscreen}
            title={m.focus.fullscreen}
          >
            <Maximize2 aria-hidden />
          </button>
          </FocusToggles>
        </div>
        <FocusEffectFrame running={!!t && f.running} progress={t ? f.progress : f.countUp ? 0 : 1} phase={t?.phase ?? "focus"}>
        <TimerRing size={224} stroke={12} progress={t ? f.progress : f.countUp ? 0 : 1} phase={t?.phase ?? "focus"}>
          <span className={`font-display text-6xl font-bold tabular-nums ${isBreak ? "text-info" : "text-zinc-50"}`}>{clock(remaining)}</span>
          <span className="mt-2 max-w-[11rem] truncate text-sm font-medium text-zinc-400">
            {t?.target ? t.target.title : !t || ready ? m.focus.ready : f.running ? m.focus.running : m.focus.paused}
          </span>
        </TimerRing>
        </FocusEffectFrame>

        <RoundDots className="-mt-2" />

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

        <CountUpSwitch ready={ready} />
        {!f.countUp && (
          <TimerLengths minutes={Math.round(plannedSec / 60)} onMinutes={(n) => (t ? f.setMinutes(n) : setMinutes(n))} phase={t?.phase ?? "focus"} ready={ready} />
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
            <button
              type="button"
              className="focus-ctl"
              onClick={f.skip}
              aria-label={t.countUp && !isBreak ? m.countUp.takeBreak : m.lite.skip}
              title={t.countUp && !isBreak ? m.countUp.takeBreak : m.lite.skip}
            >
              <SkipForward className="h-5 w-5" />
            </button>
          )}
        </div>

        <FocusNotifyNote />

        {f.summary && (
          <p className="text-sm text-zinc-500" title={m.lite.focusedToday}>
            <span className="font-display text-base font-bold text-zinc-200">{m.common.duration(Math.round(f.summary.seconds / 60))}</span>
            {" · "}
            {m.lite.sessions(f.summary.pomodoros)}
          </p>
        )}

        <nav className="flex flex-wrap items-center justify-center gap-2" aria-label={m.focusHistory.title}>
          <Link href="/focus/history" className="btn btn-ghost gap-1.5 px-3 py-1.5 text-sm">
            <History className="h-4 w-4" aria-hidden /> {m.focusHistory.open}
          </Link>
          <Link href="/focus/leaderboard" className="btn btn-ghost gap-1.5 px-3 py-1.5 text-sm">
            <Trophy className="h-4 w-4" aria-hidden /> {m.leaderboard.open}
          </Link>
        </nav>
      </section>

    </AppShell>
  );
}
