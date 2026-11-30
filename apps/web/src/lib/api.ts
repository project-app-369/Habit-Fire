import type {
  completeChapter,
  getActivity,
  getAppearance,
  getJourney,
  getHabitHistory,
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
  customTraits,
} from "@habit-fire/db";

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

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(path, {
    method: init.method ?? (init.body === undefined ? "GET" : "POST"),
    headers: init.body === undefined ? undefined : { "content-type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    credentials: "same-origin",
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as { error?: { code: string; message: string } };
  if (!res.ok) {
    if (res.status === 401 && typeof window !== "undefined") {
      // Expired or unknown session: pick up a fresh demo session and come back here.
      window.location.href = `/api/auth/demo?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
    }
    throw new ApiError(res.status, data.error?.code ?? "error", data.error?.message ?? res.statusText);
  }
  return data as T;
}

export function newKey(): string {
  return crypto.randomUUID();
}
