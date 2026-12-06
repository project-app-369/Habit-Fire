import type {
  getActivity,
  getAppearance,
  getTraitOverview,
  getFocusSummary,
  logFocusSession,
  getProfile,
  getShop,
  getTodayState,
  habits,
  projects,
  recordCompletion,
  recordHabitProgress,
  tasks,
} from "@habit-fire/db";

/** Shape of a value after a JSON round-trip (Dates become strings). */
type Jsonify<T> = T extends Date
  ? string
  : T extends (infer U)[]
    ? Jsonify<U>[]
    : T extends object
      ? { [K in keyof T]: Jsonify<T[K]> }
      : T;

export type TodayState = Jsonify<Awaited<ReturnType<typeof getTodayState>>>;
export type QueueItem = TodayState["queue"][number];
export type ProfileData = Jsonify<Awaited<ReturnType<typeof getProfile>>>;
export type ActivityData = Jsonify<Awaited<ReturnType<typeof getActivity>>>;
export type ActivityDay = ActivityData["days"][number];
export type TraitOverview = Jsonify<
  Awaited<ReturnType<typeof getTraitOverview>>
>;
export type TraitInfo = TraitOverview["traits"][number];
export type AppearanceData = Jsonify<Awaited<ReturnType<typeof getAppearance>>>;
export type ShopData = Jsonify<Awaited<ReturnType<typeof getShop>>>;
export type CompletionResult = Jsonify<
  Awaited<ReturnType<typeof recordCompletion>>
>;
export type ProgressResult = Jsonify<
  Awaited<ReturnType<typeof recordHabitProgress>>
>;
export type Habit = Jsonify<typeof habits.$inferSelect>;
export type Task = Jsonify<typeof tasks.$inferSelect>;
export type Project = Jsonify<typeof projects.$inferSelect>;
export type FocusSummary = Jsonify<Awaited<ReturnType<typeof getFocusSummary>>>;
export type FocusLogResult = Jsonify<
  Awaited<ReturnType<typeof logFocusSession>>
>;

import { publishRewardBalance } from "./reward-events";
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

// Share concurrent reads only. Never retain completed responses or reuse a read
// across a write (including authentication changes).
const inFlightReads = new Map<string, Promise<unknown>>();
export function api<T>(
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<T> {
  const method = (init.method ?? (init.body === undefined ? "GET" : "POST")).toUpperCase();
  const read = method === "GET";
  const existing = read ? inFlightReads.get(path) : undefined;
  if (existing) return existing as Promise<T>;
  if (!read) inFlightReads.clear();
  const pending = request<T>(path, { ...init, method }).finally(() => {
    if (!read) inFlightReads.clear();
    else if (inFlightReads.get(path) === pending) inFlightReads.delete(path);
  });
  if (read) inFlightReads.set(path, pending);
  return pending;
}

async function request<T>(
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<T> {
  const res = await fetch(path, {
    method: init.method ?? (init.body === undefined ? "GET" : "POST"),
    headers:
      init.body === undefined
        ? undefined
        : { "content-type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    credentials: "same-origin",
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: { code: string; message: string };
  };
  if (!res.ok) {
    if (
      res.status === 401 &&
      typeof window !== "undefined" &&
      !window.location.pathname.startsWith("/login") && window.location.pathname !== "/profile"
    ) {
      window.location.href = "/profile";
    }
    throw new ApiError(
      res.status,
      data.error?.code ?? "error",
      data.error?.message ?? res.statusText,
    );
  }
  publishRewardBalance((data as { rewardBalance?: unknown }).rewardBalance);
  return data as T;
}

export function newKey(): string {
  return crypto.randomUUID();
}
