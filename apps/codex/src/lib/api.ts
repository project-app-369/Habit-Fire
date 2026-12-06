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

// Only allowlisted reads are retained, partitioned by an opaque session scope.
const resources = new Map<string, { value: unknown; expires: number }>();
let cacheScope: string | null = null;
let cacheEpoch = 0;
const diskPrefix = "ascend:resources:v1:";
export function browserCacheSeconds(path: string): number {
  return ({ "/api/trait-catalog": 300, "/api/appearance": 30, "/api/profile": 10,
    "/api/traits": 20, "/api/projects": 60, "/api/tasks": 10, "/api/habits": 10,
    "/api/habits/history": 20, "/api/activity": 20 } as Record<string, number>)[path.split("?")[0]!] ?? 0;
}
function removeStored(scope: string | null) {
  if (!scope || typeof window === "undefined") return;
  try {
    const prefix = `${diskPrefix}${scope}:`;
    for (const key of Object.keys(window.localStorage)) if (key.startsWith(prefix)) window.localStorage.removeItem(key);
  } catch { /* Storage is optional. */ }
}
export function configureResourceCache(scope: string | null) {
  if (scope === cacheScope) return;
  removeStored(cacheScope);
  cacheScope = scope;
  resources.clear(); inFlightReads.clear(); cacheEpoch++;
}
export function invalidateResourceCache(broadcast = false) {
  resources.clear(); inFlightReads.clear(); removeStored(cacheScope); cacheEpoch++;
  if (broadcast && cacheScope && typeof window !== "undefined") {
    try { window.localStorage.setItem("ascend:resources:invalidate", JSON.stringify({ scope: cacheScope, nonce: `${Date.now()}:${Math.random()}` })); } catch {}
  }
}
function validCatalog(value: unknown) {
  return Array.isArray(value) && value.length > 0 && value.length <= 128 && value.every(t =>
    t && ["key", "name", "short", "description", "examples"].every(k => typeof t[k] === "string") &&
    /^#[a-f\d]{6}$/i.test(t.color) && Number.isFinite(t.hue) && (t.icon == null || typeof t.icon === "string"));
}
function cachedValue(path: string): { value: unknown; expires: number } | undefined {
  if (!cacheScope) return;
  let entry = resources.get(path);
  if (!entry && path === "/api/trait-catalog" && typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(`${diskPrefix}${cacheScope}:catalog`);
      if (raw && raw.length < 150_000) {
        const saved = JSON.parse(raw);
        if (Number.isFinite(saved.expires) && saved.expires <= Date.now() + 300_000 && validCatalog(saved.value)) entry = saved;
      }
    } catch {}
  }
  if (entry && entry.expires > Date.now()) { resources.set(path, entry); return entry; }
  resources.delete(path);
}
const inFlightReads = new Map<string, Promise<unknown>>();
export function api<T>(
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<T> {
  const method = (init.method ?? (init.body === undefined ? "GET" : "POST")).toUpperCase();
  const read = method === "GET";
  const saved = read && cachedValue(path);
  if (saved) return Promise.resolve(saved.value as T);
  const existing = read ? inFlightReads.get(path) : undefined;
  if (existing) return existing as Promise<T>;
  if (!read) invalidateResourceCache(true);
  const epoch = cacheEpoch, scope = cacheScope;
  const pending = request<T>(path, { ...init, method }).then(value => {
    const ttl = browserCacheSeconds(path);
    if (read && scope && epoch === cacheEpoch && ttl) {
      const expires = Date.now() + Math.min(ttl * 1000, ttl >= 300 ? 300_000 : 60_000 - Date.now() % 60_000);
      const entry = { value, expires };
      if (resources.size >= 80) resources.delete(resources.keys().next().value!);
      resources.set(path, entry);
      if (path === "/api/trait-catalog" && validCatalog(value) && typeof window !== "undefined") {
        try { window.localStorage.setItem(`${diskPrefix}${scope}:catalog`, JSON.stringify(entry)); } catch {}
      }
    }
    return value;
  }).finally(() => {
    if (!read) invalidateResourceCache(true);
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
    if (res.status === 401) invalidateResourceCache();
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
