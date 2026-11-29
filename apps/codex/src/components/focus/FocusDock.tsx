"use client";
import { PomodoroIcon } from "@/components/focus/PomodoroIcon";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
import { memo, useEffect } from "react";
import {
  ChevronDown,
  Coffee,
  Pause,
  Play,
  SkipForward,
  Square,
  Timer,
} from "lucide-react";
import { formatMinutes } from "@habit-fire/core";
import { useFocus, useFocusClock, type FocusPhase } from "./FocusProvider";
import { Sheet } from "../Sheet";
import {
  WheelPicker,
  numberOptions,
  numberRange,
} from "@/components/ui/WheelPicker";
export const FOCUS_LENGTHS = [15, 25, 30, 45, 50, 60, 90];
const PHASE_LABEL: Record<FocusPhase, string> = {
  focus: "Focus",
  short: "Short break",
  long: "Long break",
};
export function clock(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
/** Circular countdown; the arc empties as the block runs. */
export function TimerRing({
  size,
  stroke,
  progress,
  phase,
  children,
}: {
  size: number;
  stroke: number;
  progress: number;
  phase: FocusPhase;
  children?: React.ReactNode;
}) {
  const { t: tx, localeTag } = useLocale();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const color = phase === "focus" ? "var(--accent)" : "var(--info)";
  return (
    <div
      className="relative inline-flex items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--line)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(1, Math.max(0, progress)))}
          style={{ transition: "stroke-dashoffset 0.3s linear" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        {children}
      </div>
    </div>
  );
}
/** Mini player that follows the user across tabs, plus the full-screen focus view. */
export const FocusDock = memo(function FocusDock() {
  const { t: tx, localeTag } = useLocale();
  const f = useFocus();
  const remaining = useFocusClock();
  const { timer, running, sheetOpen, setSheetOpen } = f;
  useEffect(() => {
    if (!timer) return;
    const base = "ASCEND";
    document.title = `${clock(remaining)} ${tx(timer.phase === "focus" ? "Focus" : "Break")} · ${base}`;
    return () => {
      document.title = base;
    };
  }, [timer, remaining]);
  // Leave room at the bottom of the page so the mini player never hides the last rows.
  const docked = !!timer;
  useEffect(() => {
    document.body.toggleAttribute("data-focus-dock", docked);
    return () => document.body.removeAttribute("data-focus-dock");
  }, [docked]);
  if (!timer) return null;
  const progress = timer.plannedSec ? remaining / timer.plannedSec : 0;
  const isBreak = timer.phase !== "focus";
  const ready = timer.phase === "focus" && !timer.startedAt;
  return (
    <>
      {!sheetOpen && (
        <div className="animate-rise fixed inset-x-3 bottom-[calc(var(--nav-h)+0.25rem+env(safe-area-inset-bottom))] z-40 sm:inset-x-auto sm:bottom-6 sm:right-6 sm:w-80">
          <div className="card flex items-center gap-3 px-3 py-2 shadow-2xl shadow-black/60">
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              className="flex min-w-0 flex-1 items-center gap-3 text-left"
              aria-label={tx("Open focus timer")}
            >
              <TimerRing
                size={40}
                stroke={4}
                progress={progress}
                phase={timer.phase}
              >
                {isBreak ? (
                  <Coffee className="h-4 w-4 text-info" />
                ) : (
                  <Timer className="h-4 w-4 text-accent" />
                )}
              </TimerRing>
              <span className="min-w-0">
                <span
                  className={`block font-mono text-lg font-bold tabular-nums ${isBreak ? "text-info" : "text-zinc-100"}`}
                >
                  {clock(remaining)}
                </span>
                <span className="block truncate text-[11px] text-zinc-500">
                  {<LocaleText text={PHASE_LABEL[timer.phase]} />}
                  {timer.target ? ` · ${timer.target.title}` : ""}
                </span>
              </span>
            </button>
            <button
              type="button"
              className="tap rounded-full p-2 text-zinc-300 hover:bg-base"
              onClick={running ? f.pause : f.resume}
              aria-label={tx(running ? "Pause" : "Start")}
            >
              {running ? (
                <Pause className="h-5 w-5" />
              ) : (
                <Play className="h-5 w-5" />
              )}
            </button>
            <button
              type="button"
              className="tap rounded-full p-2 text-zinc-500 hover:bg-base"
              onClick={f.stop}
              aria-label={tx("Stop timer")}
            >
              <Square className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {sheetOpen && (
        <Sheet
          open={sheetOpen}
          onClose={() => setSheetOpen(false)}
          title={tx("Focus timer")}
        >
          <div className="focus-sheet flex flex-col items-center gap-5 py-3">
            <div
              className="mx-auto h-1 w-10 rounded-full bg-line sm:hidden"
              aria-hidden
            />
            <div className="flex w-full items-center justify-between">
              <p
                className={`text-xs font-semibold uppercase tracking-wider ${isBreak ? "text-info" : "text-accent"}`}
              >
                {<LocaleText text={PHASE_LABEL[timer.phase]} />}
              </p>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setSheetOpen(false)}
                aria-label={tx("Minimise")}
                title={tx("Keep running in the background")}
              >
                <ChevronDown className="h-5 w-5" />
              </button>
            </div>

            <p className="max-w-full truncate text-center text-[1rem] font-semibold text-zinc-200">
              {timer.target?.title ?? tx("Free focus")}
            </p>

            <TimerRing
              size={232}
              stroke={10}
              progress={progress}
              phase={timer.phase}
            >
              <span
                className={`font-mono text-5xl font-bold tabular-nums ${isBreak ? "text-info" : "text-zinc-50"}`}
              >
                {clock(remaining)}
              </span>
              <span className="mt-1 text-xs text-zinc-500">
                {running ? tx("running") : ready ? tx("ready") : tx("paused")}
              </span>
            </TimerRing>

            {ready && (
              <WheelPicker
                orientation="horizontal"
                ariaLabel={tx("Focus length")}
                unit={tx("min")}
                className="w-full max-w-xs"
                value={Math.round(timer.plannedSec / 60)}
                options={numberOptions(
                  numberRange(5, 120, 5, [Math.round(timer.plannedSec / 60)]),
                )}
                onChange={(m) => f.setMinutes(m)}
              />
            )}

            <div className="flex items-center gap-4">
              <button
                type="button"
                className="btn btn-ghost h-12 w-12 rounded-full p-0"
                onClick={f.stop}
                aria-label={tx("Stop")}
              >
                <Square className="h-5 w-5" />
              </button>
              <button
                type="button"
                className={`btn h-16 w-16 rounded-full p-0 ${isBreak ? "bg-info text-base" : "btn-primary"}`}
                onClick={running ? f.pause : f.resume}
                aria-label={tx(running ? "Pause" : "Start")}
              >
                {running ? (
                  <Pause className="h-7 w-7" />
                ) : (
                  <Play className="h-7 w-7 translate-x-0.5" />
                )}
              </button>
              <button
                type="button"
                className="btn btn-ghost h-12 w-12 rounded-full p-0"
                onClick={f.skip}
                aria-label={tx(isBreak ? "Skip break" : "Skip to break")}
              >
                <SkipForward className="h-5 w-5" />
              </button>
            </div>

            <div className="flex w-full flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-xs text-zinc-500">
              <span>
                <LocaleText text={"Run:"} />{" "}
                {timer.cycle > 0
                  ? Array.from(
                      { length: Math.min(timer.cycle, 8) },
                      (_, index) => <PomodoroIcon key={index} />,
                    )
                  : tx("no pomodoros yet")}
              </span>
              {f.summary && (
                <span>
                  <LocaleText text={"Today: "} />
                  {f.summary.pomodoros} <PomodoroIcon /> ·{" "}
                  {formatMinutes(Math.round(f.summary.seconds / 60))}
                </span>
              )}
            </div>
            <p className="-mt-2 text-center text-[11px] text-zinc-600">
              <LocaleText
                text={
                  "Stopping after a minute or more still saves the focus time. Full pomodoros count toward the task."
                }
              />
            </p>
          </div>
        </Sheet>
      )}
    </>
  );
});
