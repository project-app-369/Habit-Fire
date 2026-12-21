"use client";

import { useCallback, useEffect, useState } from "react";
import { MAX_GOALS_PER_YEAR, defaultPlanYear, type PlannerGoal, type PlannerLog, type PlannerPlan } from "@habit-fire/core";

/** A picture or a note on the vision board or the journey board. */
export interface BoardItem {
  id: string;
  board: "vision" | "journey";
  /** The goal it belongs to; null = general. */
  goalId: string | null;
  kind: "image" | "note";
  /** Left edge in % of the board width, top edge in px. */
  x: number;
  y: number;
  /** Width in % of the board width. */
  w: number;
  text: string;
  /** Key of the picture in IndexedDB (kind "image"). */
  imageId: string | null;
  /** "YYYY-MM-DD" the item was added or the evidence is from. */
  date: string;
}

export interface PlannerData {
  v: 1;
  /** The year the planner is showing. */
  year: number;
  goals: PlannerGoal[];
  plans: PlannerPlan[];
  logs: PlannerLog[];
  /** Back to front: the last item is on top. */
  board: BoardItem[];
  /** When this copy was last changed (ISO); cloud sync compares it between devices. */
  at?: string;
  /** Ids removed on purpose, with when, so a merge does not bring them back. */
  gone?: Record<string, string>;
}

export const PLANNER_KEY = "habitfire:goal-planner";
const KEY = PLANNER_KEY;

const emptyData = (): PlannerData => ({ v: 1, year: defaultPlanYear(), goals: [], plans: [], logs: [], board: [] });

export const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`);

function read(): PlannerData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyData();
    const d = JSON.parse(raw) as Partial<PlannerData>;
    const base = emptyData();
    return {
      v: 1,
      year: typeof d.year === "number" ? d.year : base.year,
      goals: Array.isArray(d.goals) ? d.goals : [],
      plans: Array.isArray(d.plans) ? d.plans : [],
      logs: Array.isArray(d.logs) ? d.logs : [],
      board: Array.isArray(d.board) ? d.board : [],
      at: typeof d.at === "string" ? d.at : undefined,
      gone: d.gone && typeof d.gone === "object" ? d.gone : undefined,
    };
  } catch {
    return emptyData();
  }
}

let current: PlannerData | null = null;
let failed = false;
const listeners = new Set<() => void>();

function snapshot(): PlannerData {
  return (current ??= read());
}

/** Applies a change, saves it on this device and tells every screen that shows it. */
export function updatePlanner(change: (d: PlannerData) => PlannerData) {
  const before = snapshot();
  const next = change(before);
  const at = new Date().toISOString();
  // Anything that disappeared from a list is remembered as removed, so merging with another device keeps it gone.
  const gone = { ...(next.gone ?? {}) };
  for (const k of ["goals", "plans", "logs", "board"] as const) {
    const keep = new Set((next[k] as { id: string }[]).map((x) => x.id));
    for (const x of before[k] as { id: string }[]) if (!keep.has(x.id)) gone[x.id] = at;
  }
  current = { ...next, at, gone };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
    failed = false;
  } catch {
    failed = true;
  }
  listeners.forEach((l) => l());
  if (typeof window !== "undefined") window.dispatchEvent(new Event("hf:goal-saved"));
}

/** Puts a planner document that came from the cloud (already merged) in place and refreshes every screen. */
export function replacePlanner(d: PlannerData) {
  current = d;
  try {
    localStorage.setItem(KEY, JSON.stringify(d));
  } catch {
    /* no room: the screens still show it for this visit */
  }
  listeners.forEach((l) => l());
}

export const readPlanner = (): PlannerData => snapshot();

/**
 * Joins two copies of the planner (two devices). Rows are matched by id: the copy that changed last
 * wins a row both have, rows only one has are kept, and ids removed on either side stay removed. The year shown is the newer copy's.
 */
export function mergePlanner(a: PlannerData, b: PlannerData): PlannerData {
  const t = (x?: string) => (x ? Date.parse(x) || 0 : 0);
  const [older, newer] = t(a.at) <= t(b.at) ? [a, b] : [b, a];
  const gone: Record<string, string> = { ...(older.gone ?? {}) };
  for (const [id, at] of Object.entries(newer.gone ?? {})) if (!gone[id] || t(at) > t(gone[id])) gone[id] = at;
  const join = <T extends { id: string }>(x: T[], y: T[]): T[] => {
    const ids = new Set(y.map((r) => r.id));
    const rows = [...x.filter((r) => !ids.has(r.id)), ...y];
    // Ids are never reused, so a removed id stays removed.
    return rows.filter((r) => !gone[r.id]);
  };
  return {
    v: 1,
    year: newer.year,
    goals: join(older.goals, newer.goals),
    plans: join(older.plans, newer.plans),
    logs: join(older.logs, newer.logs),
    board: join(older.board, newer.board),
    at: newer.at,
    gone,
  };
}

/** The planner's data. `ready` is false for the first render, so the server's empty page never flashes a setup screen. */
export function usePlanner() {
  const [data, setData] = useState<PlannerData>(() => emptyData());
  const [ready, setReady] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  useEffect(() => {
    const sync = () => {
      setData(snapshot());
      setSaveFailed(failed);
    };
    sync();
    setReady(true);
    listeners.add(sync);
    const onStorage = (e: StorageEvent) => {
      if (e.key !== KEY) return;
      current = read();
      sync();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(sync);
      window.removeEventListener("storage", onStorage);
    };
  }, []);
  const update = useCallback((change: (d: PlannerData) => PlannerData) => updatePlanner(change), []);
  return { data, update, ready, saveFailed };
}

export const goalsOfYear = (d: PlannerData) => d.goals.filter((g) => g.year === d.year);
export const canAddGoal = (d: PlannerData) => goalsOfYear(d).length < MAX_GOALS_PER_YEAR;

export function addGoal(d: PlannerData, goal: Omit<PlannerGoal, "id" | "year" | "vision">): PlannerData {
  if (!canAddGoal(d)) return d;
  return { ...d, goals: [...d.goals, { ...goal, id: newId(), year: d.year, vision: "" }] };
}

/** Removes a goal and what only makes sense with it: its results and vision items. Plans turn grey, journey items turn general. */
export function removeGoal(d: PlannerData, id: string): { data: PlannerData; imageIds: string[] } {
  const gone = d.board.filter((b) => b.goalId === id && b.board === "vision");
  return {
    data: {
      ...d,
      goals: d.goals.filter((g) => g.id !== id),
      logs: d.logs.filter((l) => l.goalId !== id),
      plans: d.plans.map((p) => (p.goalId === id ? { ...p, goalId: null } : p)),
      board: d.board.filter((b) => !gone.includes(b)).map((b) => (b.goalId === id ? { ...b, goalId: null } : b)),
    },
    imageIds: gone.flatMap((b) => (b.imageId ? [b.imageId] : [])),
  };
}
