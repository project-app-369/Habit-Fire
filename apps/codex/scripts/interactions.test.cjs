const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
function load(name, context = {}) {
  const output = ts.transpileModule(
    fs.readFileSync(path.join(__dirname, "../src/lib", name), "utf8"),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    },
  ).outputText;
  const box = {};
  vm.runInNewContext(output, { exports: box, ...context });
  return box;
}
const { reconcileRows } = load("collections.ts");
const { remainingSeconds } = load("focus-clock.ts");

function controlledApi() {
  const calls = [];
  const { api } = load("api.ts", {
    require: () => ({ publishRewardBalance() {} }),
    fetch: (path, init) => new Promise((resolve, reject) => calls.push({
      path, method: init.method, reject,
      resolve: value => resolve({ ok: true, json: async () => value }),
    })),
  });
  return { api, calls };
}
test("concurrent GETs share a request but completed reads are always fresh", async () => {
  const { api, calls } = controlledApi();
  const first = api("/api/profile"), second = api("/api/profile");
  assert.equal(calls.length, 1);
  assert.equal(first, second);
  calls[0].resolve({ count: 1 });
  await first;
  const next = api("/api/profile");
  assert.equal(calls.length, 2);
  calls[1].resolve({ count: 2 });
  assert.equal((await next).count, 2);
});
test("a failed shared read is evicted so retry can recover", async () => {
  const { api, calls } = controlledApi();
  const first = api("/api/state"), second = api("/api/state");
  const settled = Promise.allSettled([first, second]);
  calls[0].reject(Error("offline"));
  assert.ok((await settled).every(result => result.status === "rejected"));
  const retry = api("/api/state");
  assert.equal(calls.length, 2);
  calls[1].resolve({ ready: true });
  assert.equal((await retry).ready, true);
});
test("writes invalidate pending reads; an older read cannot evict a newer one", async () => {
  const { api, calls } = controlledApi();
  const old = api("/api/state");
  const write = api("/api/tasks", { body: { title: "new" } });
  calls[1].resolve({ saved: true });
  await write;
  const fresh = api("/api/state");
  assert.equal(calls.length, 3);
  calls[0].resolve({ old: true });
  await old;
  assert.equal(api("/api/state"), fresh);
  calls[2].resolve({ old: false });
  assert.equal((await fresh).old, false);
});
test("mutations are never coalesced", async () => {
  const { api, calls } = controlledApi();
  const first = api("/api/tasks", { body: { title: "first" } });
  const second = api("/api/tasks", { body: { title: "second" } });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].method, "POST");
  calls.forEach(call => call.resolve({ saved: true }));
  await Promise.all([first, second]);
});
test("restored timers reject obsolete or malformed storage without losing valid sessions", () => {
  const { isTimerSnapshot } = load("focus-storage.ts");
  const timer = { target: {kind:'habit',id:'saved-id',title:'Reading'}, phase:'focus', plannedSec:1500, focusSec:1500, endsAt:null, remainingSec:1200, startedAt:1234, cycle:0 };
  assert.equal(isTimerSnapshot(timer),true);
  for (const value of [null, {}, [], {...timer,phase:'old-phase'}, {...timer,remainingSec:NaN}, {...timer,endsAt:undefined}, {...timer,target:{title:{}}}]) assert.equal(isTimerSnapshot(value),false);
});

test("local recovery unregisters only this app worker and keeps unrelated caches", async () => {
  const { localCacheRecovery } = load("local-cache-recovery.ts");
  const removed=[], unregistered=[];
  const registrations=['/sw.js','/other-worker.js'].map(path=>({active:{scriptURL:'http://localhost:3003'+path},unregister:async()=>unregistered.push(path)}));
  let reloaded=0;
  const storage=new Map();
  vm.runInNewContext(localCacheRecovery,{
    location:{hostname:'localhost',reload:()=>reloaded++}, URL,
    navigator:{serviceWorker:{controller:{scriptURL:'http://localhost:3003/sw.js'},getRegistrations:async()=>registrations}},
    window:{caches:{}}, caches:{keys:async()=>['ascend-codex-v2','unrelated-cache'],delete:async key=>removed.push(key)},
    sessionStorage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)},
  });
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(unregistered,['/sw.js']);
  assert.deepEqual(removed,['ascend-codex-v2']);
  assert.equal(reloaded,1);
});

test("reward balances reject malformed or non-finite amounts", () => {
  const { isRewardBalance } = load("reward-events.ts");
  assert.equal(isRewardBalance({ coins: 10, totalXp: 25 }), true);
  for (const value of [
    null,
    {},
    { coins: NaN, totalXp: 2 },
    { coins: -1, totalXp: 2 },
    { coins: 1, totalXp: Infinity },
    { coins: "10", totalXp: 2 },
  ])
    assert.equal(isRewardBalance(value), false);
});

function rewardApi(response) {
  const events = [];
  const context = {
    window: { dispatchEvent: (e) => events.push(e) },
    CustomEvent: class {
      constructor(type, options) {
        this.type = type;
        this.detail = options.detail;
      }
    },
  };
  const rewards = load("reward-events.ts", context);
  const api = load("api.ts", {
    ...context,
    require: () => rewards,
    fetch: async () => ({
      ok: response.ok,
      status: response.ok ? 200 : 400,
      statusText: "Bad request",
      json: async () => response.body,
    }),
  }).api;
  return { api, events };
}
test("mutation balances are published before the caller receives success", async () => {
  const { api, events } = rewardApi({
    ok: true,
    body: { rewardBalance: { coins: 15, totalXp: 25 } },
  });
  const response = await api("/api/completions", { body: {} });
  assert.equal(events.length, 1);
  assert.equal(events[0].type, "ascend:reward-balance");
  assert.equal(events[0].detail, response.rewardBalance);
});
test("failed mutations do not publish rewards", async () => {
  const { api, events } = rewardApi({
    ok: false,
    body: {
      error: { code: "bad_request", message: "Rejected" },
      rewardBalance: { coins: 99, totalXp: 99 },
    },
  });
  await assert.rejects(() => api("/api/completions", { body: {} }), /Rejected/);
  assert.equal(events.length, 0);
});
test("background refresh retains unchanged collection and row identities", () => {
  const rows = [
    { id: "one", title: "Đọc sách" },
    { id: "two", title: "Exercise" },
  ];
  assert.equal(reconcileRows(rows, JSON.parse(JSON.stringify(rows))), rows);
  const next = reconcileRows(rows, [
    { ...rows[0], title: "Read" },
    { ...rows[1] },
  ]);
  assert.notEqual(next[0], rows[0]);
  assert.equal(next[1], rows[1]);
});
test("completion removal, undo insertion and reordered lists retain surviving siblings", () => {
  const rows = [{ id: "one" }, { id: "two" }];
  const completed = reconcileRows(rows, [{ id: "two" }]);
  assert.equal(completed[0], rows[1]);
  const undo = reconcileRows(completed, [{ id: "one" }, { id: "two" }]);
  assert.equal(undo[1], rows[1]);
  const reordered = reconcileRows(rows, [{ id: "two" }, { id: "one" }]);
  assert.equal(reordered[0], rows[1]);
  assert.equal(reordered[1], rows[0]);
});
test("countdown uses elapsed wall time after a background gap and clamps expiration", () => {
  const start = Date.UTC(2026, 10, 29, 23, 59, 30);
  const timer = { endsAt: start + 300000, remainingSec: 300 };
  assert.equal(remainingSeconds(timer, start + 1000), 299);
  assert.equal(remainingSeconds(timer, start + 125000), 175);
  assert.equal(remainingSeconds(timer, start + 310000), 0);
});
test("pause snapshots remain fixed and fractional seconds do not expire early", () => {
  assert.equal(
    remainingSeconds(
      { endsAt: null, remainingSec: 89 },
      Number.MAX_SAFE_INTEGER,
    ),
    89,
  );
  assert.equal(remainingSeconds({ endsAt: 1001, remainingSec: 0 }, 1000), 1);
  assert.equal(remainingSeconds({ endsAt: 1001, remainingSec: 0 }, 1001), 0);
});

test("focus preferences validate precise lengths and recover from obsolete values",()=>{const {normalizeFocusPrefs}=load("focus-prefs.ts",{require});const p=normalizeFocusPrefs({mode:"fine",focus:37,short:7,long:23,background:false});assert.equal(p.focus,37);assert.equal(p.short,7);assert.equal(p.long,23);assert.equal(p.background,false);const invalid=normalizeFocusPrefs({focus:NaN,short:-1,long:1000});assert.equal(invalid.focus,25);assert.equal(invalid.short,5);assert.equal(invalid.long,20);});

test("focus previews match global defaults and explicit item lengths",()=>{const {normalizeFocusPrefs,resolveFocusMinutes}=load("focus-prefs.ts",{require});const p=normalizeFocusPrefs({mode:"fine",focus:37});assert.equal(resolveFocusMinutes(p,"task",25),37);assert.equal(resolveFocusMinutes(p,"task",5),5);assert.equal(resolveFocusMinutes(p,"habit",25),25);assert.equal(resolveFocusMinutes(p,undefined),37);});

function loadReadiness(execute){const output=ts.transpileModule(fs.readFileSync(path.join(__dirname,"../src/app/api/health/route.ts"),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;const box={};vm.runInNewContext(output,{exports:box,require:(name)=>name==="next/server"?{NextResponse:{json:(body,options={})=>({body,status:options.status??200,headers:options.headers})}}:{getDb:()=>({execute})}});return box.GET;}
test("readiness checks the data service instead of accepting a rendered page",async()=>{const result=await loadReadiness(async()=>[])();assert.equal(result.status,200);assert.equal(result.body.database,"ready");assert.equal(result.headers["Cache-Control"],"no-store");});
test("unreachable database returns unavailable without exposing connection details",async()=>{const result=await loadReadiness(async()=>{throw Error("private connection details")})();assert.equal(result.status,503);assert.equal(result.body.database,"unavailable");assert.equal(JSON.stringify(result.body).includes("private"),false);});
