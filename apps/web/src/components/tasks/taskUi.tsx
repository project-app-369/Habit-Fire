"use client";

import type { Task } from "@/lib/api";
import { useT } from "@/lib/i18n";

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

/** Colours per priority; the words come from the message catalog (`m.priority`). */
export const PRIORITY_STYLE: Record<number, { ring: string; text: string; flag: string }> = {
  3: {
    ring: "border-rose-400/70",
    text: "text-rose-300",
    flag: "fill-rose-300 text-rose-300",
  },
  2: { ring: "border-coin", text: "text-coin", flag: "fill-coin text-coin" },
  1: { ring: "border-info", text: "text-info", flag: "fill-info text-info" },
  0: { ring: "border-zinc-600", text: "text-zinc-500", flag: "text-zinc-500" },
};

/** Row of tomatoes: filled for finished pomodoros, outlined for the rest of the estimate. */
export function PomodoroDots({ done, estimate, max = 8, size = "sm" }: { done: number; estimate: number; max?: number; size?: "sm" | "md" }) {
  const m = useT();
  const total = Math.max(done, estimate);
  if (total === 0) return null;
  const shown = Math.min(total, max);
  const dot = size === "md" ? "h-2.5 w-2.5" : "h-1.5 w-1.5";
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={m.tasks.pomodoros(done, estimate)}>
      {Array.from({ length: shown }, (_, i) => (
        <span key={i} className={`${dot} rounded-full ${i < done ? "bg-accent" : "border border-accent/60"}`} />
      ))}
      {total > max && <span className="ml-0.5 text-[10px] text-zinc-500">+{total - max}</span>}
    </span>
  );
}

export type TaskPatch = Partial<
  Pick<
    Task,
    | "title"
    | "icon"
    | "notes"
    | "status"
    | "priority"
    | "estimatedPomodoros"
    | "pomodoroMinutes"
    | "dueAt"
    | "reminderAt"
    | "repeatRule"
    | "tags"
    | "subtasks"
    | "isMit"
    | "projectId"
    | "effort"
    | "traits"
    | "customTraits"
  >
>;
