import * as SecureStore from "expo-secure-store";
import { translateServerMessage } from "@habit-fire/core";
import { activeLocale } from "./locale";
import type {
  getFocusSummary,
  getProfile,
  getTraitOverview,
  getTodayState,
  logFocusSession,
  projects,
  recordCompletion,
  recordHabitProgress,
  tasks,
} from "@habit-fire/db";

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
export type TraitOverview = Jsonify<Awaited<ReturnType<typeof getTraitOverview>>>;
export type CompletionResult = Jsonify<Awaited<ReturnType<typeof recordCompletion>>>;
export type ProgressResult = Jsonify<Awaited<ReturnType<typeof recordHabitProgress>>>;
export type Task = Jsonify<typeof tasks.$inferSelect>;
export type Project = Jsonify<typeof projects.$inferSelect>;
export type FocusSummary = Jsonify<Awaited<ReturnType<typeof getFocusSummary>>>;
export type FocusLogResult = Jsonify<Awaited<ReturnType<typeof logFocusSession>>>;

/** Set EXPO_PUBLIC_API_URL to your web server, e.g. http://192.168.1.10:3000 on the same Wi-Fi. */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:3000").replace(/\/$/, "");
const TOKEN_KEY = "habitfire.session";

let cachedToken: string | null | undefined;

export async function getToken(): Promise<string | null> {
  if (cachedToken === undefined) cachedToken = await SecureStore.getItemAsync(TOKEN_KEY);
  return cachedToken;
}

export async function setToken(token: string | null) {
  cachedToken = token;
  if (token) await SecureStore.setItemAsync(TOKEN_KEY, token);
  else await SecureStore.deleteItemAsync(TOKEN_KEY);
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = await getToken();
  // The server answers errors in this language and uses it as the default for new accounts.
  const headers: Record<string, string> = { "accept-language": activeLocale() };
  if (token) headers.authorization = `Bearer ${token}`;
  if (init.body !== undefined) headers["content-type"] = "application/json";
  const res = await fetch(`${API_URL}${path}`, {
    method: init.method ?? (init.body === undefined ? "GET" : "POST"),
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: { message: string };
  };
  if (!res.ok)
    throw new ApiError(
      res.status,
      data.error?.message
        ? translateServerMessage(activeLocale(), data.error.message)
        : `HTTP ${res.status}`,
    );
  return data as T;
}

/** RFC 4122 v4 UUID without extra dependencies (idempotency keys only). */
export function newKey(): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}
