import type {
  completeChapter,
  getActivity,
  getAppearance,
  getJourney,
  getHabitHistory,
  getTraitOverview,
  getFocusSummary,
  getFocusHistory,
  getLeaderboard,
  logFocusSession,
  getProfile,
  getShop,
  getTodayState,
  habits,
  projects,
  recordCompletion,
  recordHabitProgress,
  tasks,
  customTraits,
} from "@habit-fire/db";
import { clearCache, remember, scheduleRefresh, setFetcher, shareRefs } from "./cache";
import { devDeduped, devRequest } from "./devStats";

/** Shape of a value after a JSON round-trip (Dates become strings). */
type Jsonify<T> = T extends Date
  ? string
  : T extends (infer U)[]
    ? Jsonify<U>[]
    : T extends object
      ? { [K in keyof T]: Jsonify<T[K]> }
      : T;

export type CustomTrait = Jsonify<typeof customTraits.$inferSelect>;
export type TodayState = Jsonify<Awaited<ReturnType<typeof getTodayState>>>;
export type QueueItem = TodayState["queue"][number];
export type ProfileData = Jsonify<Awaited<ReturnType<typeof getProfile>>>;
export type ActivityData = Jsonify<Awaited<ReturnType<typeof getActivity>>>;
export type ActivityDay = ActivityData["days"][number];
export type TraitOverview = Jsonify<Awaited<ReturnType<typeof getTraitOverview>>>;
export type TraitInfo = TraitOverview["traits"][number];
export type AppearanceData = Jsonify<Awaited<ReturnType<typeof getAppearance>>>;
export type ShopData = Jsonify<Awaited<ReturnType<typeof getShop>>>;
export type CompletionResult = Jsonify<Awaited<ReturnType<typeof recordCompletion>>>;
export type ProgressResult = Jsonify<Awaited<ReturnType<typeof recordHabitProgress>>>;
/** A habit as GET /api/habits returns it: the row plus today's counter value / pomodoros done. */
export type Habit = Jsonify<typeof habits.$inferSelect> & { todayValue?: number };
export type Task = Jsonify<typeof tasks.$inferSelect>;
export type Project = Jsonify<typeof projects.$inferSelect>;
export type FocusSummary = Jsonify<Awaited<ReturnType<typeof getFocusSummary>>>;
export type JourneyData = Jsonify<Awaited<ReturnType<typeof getJourney>>>;
export type LoopData = TodayState["loop"];
export type ChapterData = NonNullable<JourneyData["chapter"]>;
export type InspirationData = JourneyData["inspirations"][number];
export type ChapterCompleteResult = Jsonify<Awaited<ReturnType<typeof completeChapter>>>;
export type HistoryData = Jsonify<Awaited<ReturnType<typeof getHabitHistory>>>;
export type HistoryHabit = HistoryData["habits"][number];
export type FocusHistory = Jsonify<Awaited<ReturnType<typeof getFocusHistory>>>;
export type FocusHistorySession = FocusHistory["sessions"][number];
export type Leaderboard = Jsonify<Awaited<ReturnType<typeof getLeaderboard>>>;
export type LeaderboardEntry = Leaderboard["entries"][number];
export type FocusLogResult = Jsonify<Awaited<ReturnType<typeof logFocusSession>>>;

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** GETs already on the wire: a second caller for the same path shares the first request. */
const inflight = new Map<string, Promise<unknown>>();

export function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const method = init.method ?? (init.body === undefined ? "GET" : "POST");
  if (method !== "GET") {
    // A read that started before this change could answer with the old state: later reads go out fresh.
    inflight.clear();
    return request<T>(path, method, init.body);
  }
  const pending = inflight.get(path);
  if (pending) {
    devDeduped();
    return pending as Promise<T>;
  }
  const p = request<T>(path, method, undefined).finally(() => {
    if (inflight.get(path) === p) inflight.delete(path);
  });
  inflight.set(path, p);
  return p;
}

async function request<T>(path: string, method: string, body: unknown): Promise<T> {
  const startedAt = Date.now();
  const res = await fetch(path, {
    method,
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: "same-origin",
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as { error?: { code: string; message: string } };
  devRequest(method, path, Date.now() - startedAt, res.ok);
  if (!res.ok) {
    if (res.status === 401 && typeof window !== "undefined") {
      clearCache();
      // Expired or unknown session: pick up a fresh demo session and come back here.
      window.location.href = `/api/auth/demo?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
    }
    throw new ApiError(res.status, data.error?.code ?? "error", data.error?.message ?? res.statusText);
  }
  if (method === "GET") {
    // Parts equal to the last answer keep their old object, so a refetch re-renders only what changed.
    const shared = shareRefs(path, data);
    remember(path, shared, startedAt);
    return shared as T;
  }
  scheduleRefresh();
  return data as T;
}

setFetcher((path) => api(path));

export function newKey(): string {
  return crypto.randomUUID();
}
