"use client";

import { Coffee, Timer } from "lucide-react";
import { Segmented } from "@/components/ui/Segmented";
import { numberOptions, numberRange } from "@/components/ui/WheelPicker";
import { useT } from "@/lib/i18n";
import {
  MAX_FOCUS_MINUTES,
  MIN_FOCUS_MINUTES,
  POMODORO_PRESETS,
  matchPreset,
  setFocusPrefs,
  useFocusPrefs,
  type PomodoroMode,
  type PomodoroPreset,
} from "@/lib/focusPrefs";
import { BREAK_OPTIONS, LONG_BREAK_OPTIONS } from "./FocusDock";
import { useFocus } from "./FocusProvider";

const focusOptions = (current: number) => numberOptions(numberRange(MIN_FOCUS_MINUTES, MAX_FOCUS_MINUTES, 1, [current]));

/** Sets the free focus length, the short break and the long break from one preset. */
function useApplyPreset() {
  const f = useFocus();
  return (p: PomodoroPreset) => {
    setFocusPrefs({ focusMinutes: p.focus });
    if (f.breakMinutes !== p.brk) f.setBreakMinutes(p.brk);
    if (f.longBreakMinutes !== p.long) f.setLongBreakMinutes(p.long);
  };
}

/** One preset as a chip: "25 · 5 · 20" with the preset's name above it. */
function PresetChip({ p, on, onPick }: { p: PomodoroPreset; on: boolean; onPick: () => void }) {
  const m = useT();
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      data-on={on}
      onClick={onPick}
      className="preset-chip"
      title={m.focus.presetSaved(p.focus, p.brk, p.long)}
    >
      <span className="preset-chip-name">{m.focus.presets[p.key]}</span>
      <span className="preset-chip-nums">
        <span>{p.focus}</span>
        <span className="preset-chip-dot" aria-hidden>
          ·
        </span>
        <span>{p.brk}</span>
        <span className="preset-chip-dot" aria-hidden>
          ·
        </span>
        <span>{p.long}</span>
      </span>
    </button>
  );
}

/**
 * Settings → Focus: only the choice between Preset (fixed focus · break · long break sets) and
 * Fine-tune (each length to the minute). Either way the lengths are picked on the Pomodoro screen.
 * The mode is per device; break lengths are saved to the account as before.
 */
export function PomodoroModeCard() {
  const m = useT();
  const prefs = useFocusPrefs();
  return (
    <section className="card flex flex-col gap-3 p-4">
      <Segmented<PomodoroMode>
        label={m.focus.mode}
        value={prefs.mode}
        onChange={(mode) => setFocusPrefs({ mode })}
        options={[
          { value: "preset", label: m.focus.modes.preset },
          { value: "fine", label: m.focus.modes.fine },
        ]}
      />
      <p className="text-xs leading-snug text-zinc-500">{prefs.mode === "preset" ? m.focus.modeHints.preset : m.focus.modeHints.fine}</p>
    </section>
  );
}

/**
 * The length controls under a timer that has not started. Preset mode: one row of preset chips.
 * Fine-tune: a focus length dial to the minute, plus the break dials (only the one that applies
 * during a break). `minutes` is this block's length; `onMinutes` changes it.
 */
export function TimerLengths({
  minutes,
  onMinutes,
  phase,
  ready,
}: {
  minutes: number;
  onMinutes: (n: number) => void;
  phase: "focus" | "short" | "long";
  ready: boolean;
}) {
  const m = useT();
  const f = useFocus();
  const prefs = useFocusPrefs();
  const apply = useApplyPreset();

  if (prefs.mode === "preset") {
    if (!ready) return null;
    const current = matchPreset(minutes, f.breakMinutes, f.longBreakMinutes);
    return (
      <div className="grid w-full max-w-md grid-cols-4 gap-1.5" role="radiogroup" aria-label={m.focus.modes.preset}>
        {POMODORO_PRESETS.map((p) => (
          <PresetChip
            key={p.key}
            p={p}
            on={current?.key === p.key}
            onPick={() => {
              apply(p);
              onMinutes(p.focus);
            }}
          />
        ))}
      </div>
    );
  }

  return (
    <>
      {ready && (
        <LengthDial icon={<Timer className="h-3.5 w-3.5 text-accent" aria-hidden />} label={m.focus.length} value={minutes} options={focusOptions(minutes)} onChange={onMinutes} />
      )}
      {(ready || phase === "short") && (
        <LengthDial icon={<Coffee className="h-3.5 w-3.5 text-info" aria-hidden />} label={m.focus.breakLength} value={f.breakMinutes} options={BREAK_OPTIONS} onChange={f.setBreakMinutes} />
      )}
      {(ready || phase === "long") && (
        <LengthDial
          icon={<Coffee className="h-3.5 w-3.5 text-info" aria-hidden />}
          label={m.focus.longBreakLength}
          value={f.longBreakMinutes}
          options={LONG_BREAK_OPTIONS}
          onChange={f.setLongBreakMinutes}
        />
      )}
    </>
  );
}

/**
 * Fine-tune length on the Pomodoro screen: a slider over the allowed minutes, with the value shown in
 * steady-width digits. Arrow keys move it a minute at a time.
 */
function LengthDial({
  icon,
  label,
  value,
  options,
  onChange,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  options: ReturnType<typeof numberOptions>;
  onChange: (v: number) => void;
}) {
  const m = useT();
  const nums = options.map((o) => o.value);
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0;
  return (
    <label className="flex w-full max-w-sm flex-col gap-1">
      <span className="flex items-center justify-between gap-2 text-[11px] text-zinc-500">
        <span className="inline-flex items-center gap-1">
          {icon} {label}
        </span>
        <span className="font-display text-sm font-bold tabular-nums text-zinc-100">
          {value} <span className="text-[11px] font-semibold text-zinc-500">{m.common.min}</span>
        </span>
      </span>
      <input
        type="range"
        className="length-slider"
        min={min}
        max={max}
        step={1}
        value={value}
        style={{ "--pct": `${pct}%` } as React.CSSProperties}
        aria-label={label}
        aria-valuetext={`${value} ${m.common.min}`}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}
