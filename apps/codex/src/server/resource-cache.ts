import "server-only";
import { createHash } from "node:crypto";
import { Redis } from "ioredis";

// Money, sessions, focus, journey versions and Today readiness stay authoritative.
export function serverCacheSeconds(path: string): number {
  const name = path.split("?")[0];
  return ({ "/api/trait-catalog": 300, "/api/appearance": 30, "/api/traits": 20,
    "/api/activity": 20, "/api/habits/history": 20, "/api/projects": 60 } as Record<string, number>)[name!] ?? 0;
}
const shared = globalThis as typeof globalThis & { __codexRedis?: Redis; __codexRedisConnecting?: Promise<void>; __codexRedisRetryAt?: number };
const prefix = "ascend:codex:resources:v1:";

async function redis(): Promise<Redis | null> {
  if (!process.env.REDIS_URL || Date.now() < (shared.__codexRedisRetryAt ?? 0)) return null;
  try {
    const client = shared.__codexRedis ??= new Redis(process.env.REDIS_URL, {
      lazyConnect: true, enableOfflineQueue: false, maxRetriesPerRequest: 0,
      connectTimeout: 180, commandTimeout: 180, retryStrategy: () => null,
    });
    if (!client.listeners("error").includes(ignoreRedisError)) client.on("error", ignoreRedisError);
    if (client.status !== "ready") {
      if (!shared.__codexRedisConnecting) shared.__codexRedisConnecting = client.connect().then(() => {}).finally(() => { shared.__codexRedisConnecting = undefined; });
      await shared.__codexRedisConnecting;
    }
    return client;
  } catch { failed(); return null; }
}
function ignoreRedisError() { /* Redis is optional; the database remains available. */ }
function failed() {
  shared.__codexRedisRetryAt = Date.now() + 15_000;
  shared.__codexRedis?.disconnect();
  shared.__codexRedis = undefined;
}
export async function invalidateUserResources(userId: string) {
  const client = await redis();
  if (!client) return;
  try {
    await client.multi().incr(`${prefix}${userId}:version`).expire(`${prefix}${userId}:version`, 86400).exec();
  } catch { failed(); }
}

const pending = new Map<string, Promise<unknown>>();
export async function cachedResource(userId: string, path: string, ttl: number, load: () => Promise<unknown>) {
  const client = await redis();
  if (!client) return { value: await load(), cache: "BYPASS" };
  const versionKey = `${prefix}${userId}:version`;
  const key = `${prefix}${userId}:data:${createHash("sha256").update(path).digest("hex")}`;
  let version = "0";
  try {
    const [current, raw] = await client.mget(versionKey, key);
    version = current ?? "0";
    if (raw) {
      const entry = JSON.parse(raw);
      if (entry.version === version) return { value: entry.value, cache: "HIT" };
    }
  } catch { failed(); return { value: await load(), cache: "BYPASS" }; }
  const requestKey = `${key}:${version}`;
  let work = pending.get(requestKey);
  if (!work) {
    work = load().finally(() => { if (pending.get(requestKey) === work) pending.delete(requestKey); });
    pending.set(requestKey, work);
  }
  const value = await work;
  if (!(value instanceof Response)) {
    try {
      // A request begun before a mutation cannot repopulate the cache afterward.
      const seconds = Math.max(1, Math.min(ttl, Math.ceil((60_000 - Date.now() % 60_000) / 1000)));
      await client.eval("if (redis.call('GET', KEYS[1]) or '0') == ARGV[1] then return redis.call('SET', KEYS[2], ARGV[2], 'EX', ARGV[3]) end", 2,
        versionKey, key, version, JSON.stringify({ version, value }), ttl >= 300 ? ttl : seconds);
    } catch { failed(); }
  }
  return { value, cache: "MISS" };
}
