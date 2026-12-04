"use client";
import { useSyncExternalStore } from "react";
export const FOCUS_PREFS_KEY = "ascend.codex.focus-prefs.v1";
export const FOCUS_PRESETS = [[15, 3, 10], [25, 5, 20], [50, 10, 30], [90, 15, 30]] as const;
export type FocusPrefs = {
    mode: "preset" | "fine";
    focus: number;
    short: number;
    long: number;
    background: boolean;
};
const defaults: FocusPrefs = { mode: "preset", focus: 25, short: 5, long: 20, background: true };
let raw: string | null | undefined, current = defaults;
export function normalizeFocusPrefs(value: unknown): FocusPrefs {
    const p = value && typeof value === "object" ? value as Partial<FocusPrefs> : {};
    const minute = (v: unknown, fallback: number, max: number) => typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= max ? v : fallback;
    if (p.mode !== "fine") {
        const [focus, short, long] = FOCUS_PRESETS.find(v => v[0] === p.focus) ?? FOCUS_PRESETS[1];
        return { mode: "preset", focus, short, long, background: typeof p.background === "boolean" ? p.background : true };
    }
    return { mode: p.mode === "fine" ? "fine" : "preset", focus: minute(p.focus, 25, 120), short: minute(p.short, 5, 60), long: minute(p.long, 20, 120), background: typeof p.background === "boolean" ? p.background : true };
}
export function getFocusPrefs(): FocusPrefs {
    try {
        const next = localStorage.getItem(FOCUS_PREFS_KEY);
        if (next !== raw) {
            raw = next;
            current = normalizeFocusPrefs(next ? JSON.parse(next) : null);
        }
    }
    catch {
        current = defaults;
    }
    return current;
}
export function setFocusPrefs(patch: Partial<FocusPrefs>) {
    current = normalizeFocusPrefs({ ...getFocusPrefs(), ...patch });
    try {
        raw = JSON.stringify(current);
        localStorage.setItem(FOCUS_PREFS_KEY, raw);
    }
    catch { }
    window.dispatchEvent(new Event("ascend:focus-prefs"));
}
function subscribe(fn: () => void) { window.addEventListener("ascend:focus-prefs", fn); window.addEventListener("storage", fn); return () => { window.removeEventListener("ascend:focus-prefs", fn); window.removeEventListener("storage", fn); }; }
export function useFocusPrefs() { return useSyncExternalStore(subscribe, getFocusPrefs, () => defaults); }

export function resolveFocusMinutes(prefs:FocusPrefs,kind:"habit"|"task"|undefined,minutes?:number){return minutes && Number.isFinite(minutes) && minutes>=1 && minutes<=120 && (kind==="habit"||minutes!==25)?minutes:prefs.focus;}
