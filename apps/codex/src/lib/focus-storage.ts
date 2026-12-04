import type { TimerState } from "../components/focus/FocusProvider";
/** Storage can contain an older app's shape, even when the JSON is valid. */
export function isTimerSnapshot(value: unknown): value is TimerState {
    if (!value || typeof value !== "object")
        return false;
    const t = value as Record<string, unknown>;
    const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
    if (!["focus", "short", "long"].includes(String(t.phase)))
        return false;
    if (!finite(t.plannedSec) || t.plannedSec < 60 || t.plannedSec > 14400)
        return false;
    if (!finite(t.focusSec) || t.focusSec < 60 || t.focusSec > 14400)
        return false;
    if (!finite(t.remainingSec) || t.remainingSec < 0 || t.remainingSec > t.plannedSec)
        return false;
    if (!finite(t.startedAt) || t.startedAt < 0 || !Number.isInteger(t.cycle) || (t.cycle as number) < 0)
        return false;
    if (t.endsAt !== null && (!finite(t.endsAt) || t.endsAt <= 0))
        return false;
    if (t.target === null)
        return true;
    if (!t.target || typeof t.target !== "object")
        return false;
    const target = t.target as Record<string, unknown>;
    return ["habit", "task"].includes(String(target.kind)) && typeof target.id === "string" && typeof target.title === "string";
}
