"use client";

import { Coffee } from "lucide-react";
import { Segmented } from "@/components/ui/Segmented";
import { InlineWheel, numberOptions, numberRange } from "@/components/ui/WheelPicker";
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
 * The length controls under a timer that has not started. Preset mode: the four preset chips in
 * two rows (2 × 2). Fine-tune: three open number dials under the ring, focus length first, then the
 * break and the long break, each captioned with a cup (only the one that applies during a break). `minutes` is this block's length; `onMinutes` changes it.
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
      <div className="preset-grid" role="radiogroup" aria-label={m.focus.modes.preset}>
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
    <div className="flex w-full max-w-sm flex-col gap-2.5">
      {ready && <LengthDial label={m.focus.length} value={minutes} options={focusOptions(minutes)} onChange={onMinutes} />}
      {(ready || phase === "short") && (
        <LengthDial caption label={m.focus.breakLength} value={f.breakMinutes} options={BREAK_OPTIONS} onChange={f.setBreakMinutes} />
      )}
      {(ready || phase === "long") && (
        <LengthDial caption label={m.focus.longBreakLength} value={f.longBreakMinutes} options={LONG_BREAK_OPTIONS} onChange={f.setLongBreakMinutes} />
      )}
    </div>
  );
}

/**
 * Fine-tune length on the Pomodoro screen: an open number dial (flick, drag, tap a neighbour or use
 * the arrow keys); the chosen minute sits highlighted in the middle and its neighbours fade out.
 * Break dials carry a cup caption above; the focus dial sits right under the ring without one.
 */
function LengthDial({
  caption = false,
  label,
  value,
  options,
  onChange,
}: {
  caption?: boolean;
  label: string;
  value: number;
  options: ReturnType<typeof numberOptions>;
  onChange: (v: number) => void;
}) {
  const m = useT();
  return (
    <div className="flex w-full flex-col gap-1">
      {caption && (
        <span className="inline-flex items-center justify-center gap-1 text-[11px] text-zinc-500" aria-hidden>
          <Coffee className="h-3.5 w-3.5 text-info" /> {label}
        </span>
      )}
      <InlineWheel flat value={value} options={options} onChange={onChange} ariaLabel={label} unit={m.common.min} itemSize={52} className="length-wheel" />
    </div>
  );
}
