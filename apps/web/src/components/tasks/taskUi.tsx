"use client";

import type { Task } from "@/lib/api";

/** The viewer's local calendar day (YYYY-MM-DD) for a timestamp. */
export function localDay(d: string | Date): string {
  return new Date(d).toLocaleDateString("en-CA");
}

export function todayLocal(): string {
  return localDay(new Date());
}

/** ISO timestamp for a local date (and optional HH:MM time, default 09:00). */
export function dayToIso(day: string, time = "09:00"): string {
  return new Date(`${day}T${time}:00`).toISOString();
}

export function localTime(d: string): string {
  const date = new Date(d);
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

/** Value for <input type="datetime-local">. */
export function toLocalInput(d: string | null): string {
  if (!d) return "";
  const date = new Date(d);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export const PRIORITY_STYLE: Record<number, { ring: string; text: string; flag: string; label: string }> = {
  3: { ring: "border-red-500", text: "text-red-400", flag: "fill-red-500 text-red-500", label: "High" },
  2: { ring: "border-gold", text: "text-gold", flag: "fill-gold text-gold", label: "Medium" },
  1: { ring: "border-inferno", text: "text-inferno", flag: "fill-inferno text-inferno", label: "Low" },
  0: { ring: "border-zinc-600", text: "text-zinc-500", flag: "text-zinc-500", label: "None" },
};

/** Row of tomatoes: filled for finished pomodoros, outlined for the rest of the estimate. */
export function PomodoroDots({ done, estimate, max = 8, size = "sm" }: { done: number; estimate: number; max?: number; size?: "sm" | "md" }) {
  const total = Math.max(done, estimate);
  if (total === 0) return null;
  const shown = Math.min(total, max);
  const dot = size === "md" ? "h-2.5 w-2.5" : "h-1.5 w-1.5";
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${done} of ${estimate} pomodoros`}>
      {Array.from({ length: shown }, (_, i) => (
        <span key={i} className={`${dot} rounded-full ${i < done ? "bg-ember" : "border border-ember/60"}`} />
      ))}
      {total > max && <span className="ml-0.5 text-[10px] text-zinc-500">+{total - max}</span>}
    </span>
  );
}

/** Tappable tomato scale used to set an estimate (tap the same dot again to clear). */
export function EstimatePicker({ value, onChange, max = 8 }: { value: number; onChange: (n: number) => void; max?: number }) {
  return (
    <div className="flex items-center gap-1" role="radiogroup" aria-label="Pomodoro estimate" data-no-swipe>
      {Array.from({ length: max }, (_, i) => {
        const n = i + 1;
        const on = n <= value;
        return (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={n === value}
            aria-label={`${n} pomodoro${n > 1 ? "s" : ""}`}
            onClick={() => onChange(n === value ? 0 : n)}
            className="tap flex items-center justify-center rounded-full p-0.5 sm:p-1"
          >
            <span className={`block h-4 w-4 rounded-full transition-all ${on ? "scale-100 bg-ember shadow-[0_0_8px_rgb(255_107_44/0.5)]" : "scale-90 border border-zinc-600"}`} />
          </button>
        );
      })}
    </div>
  );
}

export type TaskPatch = Partial<
  Pick<
    Task,
    "title" | "notes" | "status" | "priority" | "estimatedPomodoros" | "pomodoroMinutes" | "dueAt" | "reminderAt" | "repeatRule" | "tags" | "subtasks" | "isMit" | "projectId" | "difficultyTier" | "attributeTag"
  >
>;
