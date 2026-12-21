/*
 * Developer mode counters. Always cheap and in memory (since this page was loaded), so the numbers are
 * meaningful the moment the Developer card on Profile is switched on. Nothing leaves the device.
 */

export interface DevCounters {
  /** api() calls by method; on the Pages build these are answered by the in-browser database. */
  get: number;
  write: number;
  failed: number;
  /** A second caller shared a GET already on the wire. */
  deduped: number;
  /** Pages that seeded themselves from the cache (hit) or found nothing (miss). */
  cacheHit: number;
  cacheMiss: number;
  /** Pull to refresh runs, and how often the page tree was remounted by them. */
  pullRefresh: number;
  remounts: number;
  /** Cloud sync comparisons started by a refresh. */
  syncRuns: number;
  totalMs: number;
  slowestMs: number;
  slowestPath: string;
  lastPath: string;
  lastAt: number;
  lastRefreshAt: number;
  since: number;
}

const fresh = (): DevCounters => ({
  get: 0, write: 0, failed: 0, deduped: 0, cacheHit: 0, cacheMiss: 0, pullRefresh: 0, remounts: 0, syncRuns: 0,
  totalMs: 0, slowestMs: 0, slowestPath: "", lastPath: "", lastAt: 0, lastRefreshAt: 0, since: Date.now(),
});

let c = fresh();
const listeners = new Set<() => void>();
let queued = false;
/** Notifications are batched so a burst of requests costs one repaint. */
function emit() {
  if (queued || typeof window === "undefined") return;
  queued = true;
  setTimeout(() => {
    queued = false;
    listeners.forEach((l) => l());
  }, 250);
}

export const devCounters = (): DevCounters => c;
export function subscribeDev(l: () => void) {
  listeners.add(l);
  return () => void listeners.delete(l);
}
export function resetDev() {
  c = fresh();
  emit();
}

export function devRequest(method: string, path: string, ms: number, ok: boolean) {
  if (method === "GET") c.get++;
  else c.write++;
  if (!ok) c.failed++;
  c.totalMs += ms;
  if (ms > c.slowestMs) {
    c.slowestMs = ms;
    c.slowestPath = `${method} ${path}`;
  }
  c.lastPath = `${method} ${path}`;
  c.lastAt = Date.now();
  emit();
}
export const devDeduped = () => void (c.deduped++, emit());
export const devCache = (hit: boolean) => void (hit ? c.cacheHit++ : c.cacheMiss++, emit());
export const devPull = () => void (c.pullRefresh++, (c.lastRefreshAt = Date.now()), emit());
export const devRemount = () => void (c.remounts++, emit());
export const devSyncRun = () => void (c.syncRuns++, emit());

/* ---------- Switch (persisted) ---------- */

const KEY = "hf.dev";
export function devEnabled(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}
export function setDevEnabled(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {
    /* private mode: the switch just resets on reload */
  }
}

/* ---------- Point-in-time readings ---------- */

export interface DevSnapshot {
  /** Chromium only; null elsewhere. Bytes. */
  heapUsed: number | null;
  heapTotal: number | null;
  heapLimit: number | null;
  domNodes: number;
  /** Bytes the origin stores (localStorage, IndexedDB, caches) and the quota. */
  storageUsed: number | null;
  storageQuota: number | null;
  localStorageBytes: number;
  localStorageKeys: number;
  cacheBytes: number;
  cacheKeys: number;
  /** Requests the browser really made (document, scripts, wasm, fetch…) and bytes over the wire. */
  netRequests: number;
  netBytes: number;
  online: boolean;
}

export async function readSnapshot(): Promise<DevSnapshot> {
  const mem = (performance as Performance & { memory?: { usedJSHeapSize: number; totalJSHeapSize: number; jsHeapSizeLimit: number } }).memory;
  let storageUsed: number | null = null;
  let storageQuota: number | null = null;
  try {
    const e = await navigator.storage?.estimate?.();
    if (e) {
      storageUsed = e.usage ?? null;
      storageQuota = e.quota ?? null;
    }
  } catch {
    /* not available */
  }
  let lsBytes = 0;
  let lsKeys = 0;
  let cacheBytes = 0;
  let cacheKeys = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)!;
      // UTF-16: two bytes per character, which is how browsers count the quota.
      const size = (k.length + (localStorage.getItem(k)?.length ?? 0)) * 2;
      lsBytes += size;
      lsKeys++;
      if (k.startsWith("hf:c:")) {
        cacheBytes += size;
        cacheKeys++;
      }
    }
  } catch {
    /* ignore */
  }
  const res = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
  const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  return {
    heapUsed: mem?.usedJSHeapSize ?? null,
    heapTotal: mem?.totalJSHeapSize ?? null,
    heapLimit: mem?.jsHeapSizeLimit ?? null,
    domNodes: document.getElementsByTagName("*").length,
    storageUsed,
    storageQuota,
    localStorageBytes: lsBytes,
    localStorageKeys: lsKeys,
    cacheBytes,
    cacheKeys,
    netRequests: res.length + (nav ? 1 : 0),
    netBytes: res.reduce((n, r) => n + r.transferSize, 0) + (nav?.transferSize ?? 0),
    online: navigator.onLine,
  };
}
