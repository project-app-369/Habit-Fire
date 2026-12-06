const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
function load(file, context = {}) {
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, "../src", file), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(code, { exports, ...context });
  return exports;
}
function browser() {
  const storage = {};
  Object.defineProperties(storage, {
    getItem: { value: key => storage[key] ?? null }, setItem: { value: (key, value) => { storage[key] = value; } }, removeItem: { value: key => { delete storage[key]; } },
  });
  const calls = [];
  const client = load("lib/api.ts", { window: { localStorage: storage }, require: () => ({ publishRewardBalance() {} }), fetch: (url, init) => new Promise(resolve => calls.push({ url, init, resolve: value => resolve({ ok: true, json: async () => value }) })) });
  return { ...client, calls, storage };
}
test("memory reads are scoped, reused, and invalidated after a write", async () => {
  const c = browser(); c.configureResourceCache("owner-a");
  const first = c.api("/api/profile"); c.calls[0].resolve({ user: "a" }); await first;
  assert.equal((await c.api("/api/profile")).user, "a"); assert.equal(c.calls.length, 1);
  const write = c.api("/api/tasks", { body: { title: "new" } }); c.calls[1].resolve({ ok: true }); await write;
  const fresh = c.api("/api/profile"); assert.equal(c.calls.length, 3); c.calls[2].resolve({ user: "updated" }); await fresh;
  c.configureResourceCache("owner-b"); const other = c.api("/api/profile"); c.calls[3].resolve({ user: "b" }); assert.equal((await other).user, "b");
});
test("balances and Today state always revalidate even with a configured scope", async () => {
  const c = browser(); c.configureResourceCache("owner");
  for (const endpoint of ["/api/rewards", "/api/state", "/api/focus", "/api/journey"]) {
    for (let i = 0; i < 2; i++) { const work = c.api(endpoint); c.calls.at(-1).resolve({ i }); assert.equal((await work).i, i); }
  }
  assert.equal(c.calls.length, 8);
});
test("a read started before a mutation cannot refill memory after it", async () => {
  const c = browser(); c.configureResourceCache("owner");
  const old = c.api("/api/profile"), write = c.api("/api/tasks", { body: {} });
  c.calls[1].resolve({}); await write; c.calls[0].resolve({ old: true }); await old;
  const next = c.api("/api/profile"); assert.equal(c.calls.length, 3); c.calls[2].resolve({ old: false }); assert.equal((await next).old, false);
});
test("disk cache accepts only valid unexpired catalog data for its owner", async () => {
  const c = browser(); c.configureResourceCache("owner");
  const key = "ascend:resources:v1:owner:catalog";
  c.storage.setItem(key, JSON.stringify({ expires: Date.now() + 100_000, value: [{ broken: true }] }));
  const missing = c.api("/api/trait-catalog"); assert.equal(c.calls.length, 1);
  const valid = [{ key: "fitness", name: "Physical", short: "Physical", description: "Body", examples: "Walk", color: "#123456", hue: 140 }];
  c.calls[0].resolve(valid); await missing; assert.ok(c.storage.getItem(key));
  const restored = load("lib/api.ts", { window: { localStorage: c.storage }, require: () => ({ publishRewardBalance() {} }), fetch: () => assert.fail("valid disk catalog should avoid a network request") });
  restored.configureResourceCache("owner");
  assert.equal((await restored.api("/api/trait-catalog"))[0].key, "fitness");
  c.configureResourceCache("other"); assert.equal(c.storage.getItem(key), null);
  c.storage.setItem("ascend:resources:v1:other:catalog", JSON.stringify({ expires: Date.now() - 1, value: valid }));
  const expired = c.api("/api/trait-catalog"); assert.equal(c.calls.length, 2); c.calls[1].resolve(valid); await expired;
});

function server(failing = false) {
  const data = new Map();
  class Redis {
    status = "wait";
    listeners() { return []; } on() {} disconnect() {}
    async connect() { this.status = "ready"; }
    async mget(...keys) { if (failing) throw Error("offline"); return keys.map(k => data.get(k) ?? null); }
    multi() { const chain = { incr: key => { data.set(key, String(Number(data.get(key) ?? 0) + 1)); return chain; }, expire: () => chain, exec: async () => [] }; return chain; }
    async eval(_script, _count, versionKey, key, version, value) { if ((data.get(versionKey) ?? "0") === version) data.set(key, value); }
  }
  const cache = load("server/resource-cache.ts", { Response, process: { env: { REDIS_URL: "redis://test" } }, require: name => name === "node:crypto" ? require(name) : name === "ioredis" ? { Redis } : {} });
  return { ...cache, data };
}
test("Redis reads isolate users and share data until their generation changes", async () => {
  const c = server(); let count = 0;
  const read = id => c.cachedResource(id, "/api/traits", 20, async () => ({ id, count: ++count }));
  assert.equal((await read("a")).cache, "MISS"); assert.equal((await read("a")).cache, "HIT");
  assert.equal((await read("b")).value.id, "b"); await c.invalidateUserResources("a");
  assert.equal((await read("a")).cache, "MISS"); assert.equal(count, 3);
});
test("Redis generation prevents an old in-flight result from being cached", async () => {
  const c = server(); let finish, started;
  const ready = new Promise(resolve => { started = resolve; });
  const old = c.cachedResource("a", "/api/traits", 20, () => { started(); return new Promise(resolve => { finish = resolve; }); });
  await ready; await c.invalidateUserResources("a"); finish({ old: true }); await old;
  const next = await c.cachedResource("a", "/api/traits", 20, async () => ({ old: false }));
  assert.equal(next.cache, "MISS"); assert.equal(next.value.old, false);
});
test("Redis failure bypasses cache and leaves authoritative endpoints uncached", async () => {
  const c = server(true);
  assert.equal((await c.cachedResource("a", "/api/traits", 20, async () => "database")).value, "database");
  for (const endpoint of ["/api/state", "/api/rewards", "/api/focus", "/api/journey", "/api/auth/login"]) assert.equal(c.serverCacheSeconds(endpoint), 0);
});

test("service worker never stores authenticated navigation or intercepts API bodies", async () => {
  const listeners = {}, writes = [];
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../public/sw.js"), "utf8"), {
    URL, self: { location: { origin: "https://app.test" }, addEventListener: (type, fn) => { listeners[type] = fn; } },
    caches: { open: async () => ({ put: (...args) => writes.push(args), match: async () => "offline" }) },
    fetch: async () => "network",
  });
  let response;
  listeners.fetch({ request: { method: "GET", url: "https://app.test/api/state" }, respondWith: () => assert.fail("API intercepted") });
  listeners.fetch({ request: { method: "GET", mode: "navigate", url: "https://app.test/profile" }, respondWith: value => { response = value; } });
  assert.equal(await response, "network"); assert.equal(writes.length, 0);
});
