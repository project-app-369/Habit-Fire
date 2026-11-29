const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
function load(name) {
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
  vm.runInNewContext(output, { exports: box });
  return box;
}
const { reconcileRows } = load("collections.ts");
const { remainingSeconds } = load("focus-clock.ts");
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
