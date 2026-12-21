/*
 * Stale-while-revalidate cache for GET /api/* responses.
 *
 * Every successful GET is kept in memory (survives client-side navigation) and in localStorage
 * (survives a reload or reopening the app). A page shows the cached copy before its first paint,
 * then its usual fetch replaces it with fresh data a moment later. Nothing is ever served from the
 * cache *instead* of the network: the server stays the source of truth.
 *
 * Safety rules:
 * - Entries are tied to the build (a deploy can change payload shapes) and to the local day
 *   (yesterday's "today" must never flash up as today's).
 * - The whole cache is dropped on sign-in, sign-out and an expired session, so one account
 *   never sees another's data on a shared device.
 * - Writes after a change (tick, edit, delete…) refresh the core lists in the background so the
 *   next tab opens with the new state rather than the one from before the change.
 */

import { devCache } from "./devStats";

const PREFIX = "hf:c:";
const VERSION = process.env.NEXT_PUBLIC_BUILD_ID ?? "dev";
/** Skip storing very large payloads; localStorage is ~5 MB per origin and shared with settings. */
const MAX_BYTES = 400_000;

interface Entry {
  /** Build that produced it. */
  v: string;
  /** Local date (YYYY-MM-DD) when it was fetched. */
  d: string;
  /** Fetch time, ms. */
  t: number;
  data: unknown;
}

const memory = new Map<string, Entry>();

function localDay(now = new Date()) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

const usable = (e: Entry | undefined): e is Entry => !!e && e.v === VERSION && e.d === localDay();

function read(path: string): Entry | undefined {
  const hit = memory.get(path);
  if (hit) return usable(hit) ? hit : undefined;
  if (typeof window === "undefined") return undefined;
  try {
    const raw = window.localStorage.getItem(PREFIX + path);
    if (!raw) return undefined;
    const entry = JSON.parse(raw) as Entry;
    if (!usable(entry)) {
      window.localStorage.removeItem(PREFIX + path);
      return undefined;
    }
    memory.set(path, entry);
    return entry;
  } catch {
    return undefined;
  }
}

/** The cached response for a GET path, if one from today and this build exists. */
export function peek<T>(path: string): T | undefined {
  const hit = read(path)?.data as T | undefined;
  devCache(hit !== undefined);
  return hit;
}

/** How old the cached copy is, in ms (Infinity when there is none). */
export function ageOf(path: string): number {
  const e = read(path);
  return e ? Date.now() - e.t : Number.POSITIVE_INFINITY;
}

/**
 * Gives back `next` with every part that equals the previous response for this path replaced by
 * the previous object itself. A refetch after a sync then hands the page the same references for
 * everything that did not change, so only the rows that really changed re-render.
 */
export function shareRefs<T>(path: string, next: T): T {
  const prev = memory.get(path)?.data;
  return prev === undefined ? next : (replaceEqualDeep(prev, next) as T);
}

function replaceEqualDeep(a: unknown, b: unknown): unknown {
  if (a === b) return a;
  if (Array.isArray(a) && Array.isArray(b)) {
    let same = a.length === b.length;
    const out = b.map((v, i) => {
      const r = replaceEqualDeep(a[i], v);
      if (r !== a[i]) same = false;
      return r;
    });
    return same ? a : out;
  }
  if (a && b && typeof a === "object" && typeof b === "object" && !Array.isArray(a) && !Array.isArray(b)) {
    const ak = Object.keys(a as object);
    const bk = Object.keys(b as object);
    let same = ak.length === bk.length;
    const out: Record<string, unknown> = {};
    for (const k of bk) {
      const r = replaceEqualDeep((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]);
      out[k] = r;
      if (r !== (a as Record<string, unknown>)[k] || !(k in (a as object))) same = false;
    }
    return same ? a : out;
  }
  return b;
}

/** Store a fresh GET response. Called by api() for every successful GET. */
export function remember(path: string, data: unknown, startedAt = Date.now()) {
  if (!path.startsWith("/api/") || path.startsWith("/api/auth/")) return;
  // A slow older request must not overwrite what a newer one already stored.
  const current = memory.get(path);
  if (current && current.t > startedAt) return;
  const entry: Entry = { v: VERSION, d: localDay(), t: startedAt, data };
  memory.set(path, entry);
  if (typeof window === "undefined") return;
  try {
    const raw = JSON.stringify(entry);
    if (raw.length > MAX_BYTES) {
      window.localStorage.removeItem(PREFIX + path);
      return;
    }
    window.localStorage.setItem(PREFIX + path, raw);
  } catch {
    // Quota or private mode: the in-memory copy still speeds up tab switches.
    pruneStorage();
  }
}

/** Forget everything (sign-in, sign-out, expired session). */
export function clearCache() {
  memory.clear();
  if (typeof window === "undefined") return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k?.startsWith(PREFIX)) keys.push(k);
    }
    keys.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
}

/** Drop entries from other builds or days, oldest first, to make room. */
function pruneStorage() {
  try {
    const entries: { k: string; t: number; ok: boolean }[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k?.startsWith(PREFIX)) continue;
      try {
        const e = JSON.parse(window.localStorage.getItem(k) ?? "") as Entry;
        entries.push({ k, t: e.t, ok: usable(e) });
      } catch {
        entries.push({ k, t: 0, ok: false });
      }
    }
    entries.sort((a, b) => Number(a.ok) - Number(b.ok) || a.t - b.t);
    entries.slice(0, Math.max(1, Math.ceil(entries.length / 2))).forEach((e) => window.localStorage.removeItem(e.k));
  } catch {
    /* ignore */
  }
}

/* ---------- Background refresh ---------- */

type Fetcher = (path: string) => Promise<unknown>;
let fetcher: Fetcher | null = null;
/** api.ts registers itself here (avoids a circular import). */
export function setFetcher(f: Fetcher) {
  fetcher = f;
}

/** Lists most tabs read; refreshed after any change so the next tab opens up to date. */
const CORE = (p: string) => p === "/api/state" || p.startsWith("/api/habits") || p.startsWith("/api/tasks") || p === "/api/focus";

let refreshTimer: ReturnType<typeof setTimeout> | undefined;
let lastWrite = 0;
/** Called by api() after a successful POST/PATCH/DELETE. Debounced so a burst of ticks costs one refresh. */
export function scheduleRefresh() {
  if (typeof window === "undefined") return;
  lastWrite = Date.now();
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    // Skip what the page itself already reloaded after the change.
    const paths = [...memory.entries()].filter(([p, e]) => CORE(p) && e.t < lastWrite).map(([p]) => p);
    // Other cached pages (traits, journey…) are left as they are and revalidate when opened.
    paths.forEach((p) => void fetcher?.(p).catch(() => {}));
  }, 900);
}

/**
 * Warm the cache for the main tabs once the browser is idle, so the first visit to each tab after
 * opening the app is instant. Paths fetched in the last `maxAgeMs` are skipped.
 */
export function warm(paths: string[], maxAgeMs = 5 * 60_000) {
  if (typeof window === "undefined" || !fetcher) return;
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (conn?.saveData) return;
  const todo = paths.filter((p) => ageOf(p) > maxAgeMs);
  if (!todo.length) return;
  const run = () => {
    // One at a time keeps the server and a slow phone connection free for what the user is doing.
    todo.reduce<Promise<unknown>>((chain, p) => chain.then(() => fetcher?.(p).catch(() => {})), Promise.resolve());
  };
  const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
  if (idle) idle(run, { timeout: 3000 });
  else setTimeout(run, 1200);
}
