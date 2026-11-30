const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
const box = {};
const compiled = ts.transpileModule(
  fs.readFileSync(path.join(__dirname, "../src/lib/dot-history.ts"), "utf8"),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  },
).outputText;
vm.runInNewContext(compiled, { exports: box, require });
const { dotWeeks } = box;
const { dotView } = box;

test("week and month periods select fitted calendars while year histories keep columns", () => {
  assert.equal(dotView("2026-11-23", "2026-11-29"), "week");
  assert.equal(dotView("2024-02-01", "2024-02-29"), "month");
  assert.equal(dotView("2026-11-01", "2026-11-30"), "month");
  assert.equal(dotView("2026-01-01", "2026-12-31"), "year");
});

test("year dots preserve every date and Monday-first weekday alignment", () => {
  const weeks = dotWeeks("2026-01-01", "2026-12-31");
  assert.ok(weeks.every((week) => week.length === 7));
  assert.equal(weeks[0][3], "2026-01-01");
  const dates = weeks.flat().filter(Boolean);
  assert.equal(dates.length, 365);
  assert.equal(new Set(dates).size, 365);
  assert.equal(dates.at(-1), "2026-12-31");
});
test("leap year fits all 366 days without dropping February 29", () => {
  const dates = dotWeeks("2024-01-01", "2024-12-31").flat().filter(Boolean);
  assert.equal(dates.length, 366);
  assert.ok(dates.includes("2024-02-29"));
});
test("week crossing a month keeps one column of seven and bounded custom periods stay exact", () => {
  const weeks = dotWeeks("2026-11-30", "2026-12-06");
  assert.equal(weeks.length, 1);
  assert.equal(weeks[0][0], "2026-11-30");
  assert.equal(weeks[0][6], "2026-12-06");
  assert.equal(
    dotWeeks("2026-11-20", "2026-11-27").flat().filter(Boolean).length,
    8,
  );
});
test("malformed, impossible, reversed and oversized periods do not render misleading dates", () => {
  for (const [from, to] of [
    ["bad", "2026-11-29"],
    ["2026-02-30", "2026-03-03"],
    ["2026-12-01", "2026-11-01"],
    ["2010-01-01", "2026-12-31"],
  ])
    assert.equal(dotWeeks(from, to).length, 0);
});

test("multi-year custom dots preserve leap days, boundaries and weekly columns", () => {
  const weeks = dotWeeks("2024-01-01", "2026-12-31");
  const dates = weeks.flat().filter(Boolean);
  assert.equal(dotView("2024-01-01", "2026-12-31"), "year");
  assert.equal(dates.length, 1096);
  assert.equal(new Set(dates).size, 1096);
  assert.equal(dates[0], "2024-01-01");
  assert.equal(dates.at(-1), "2026-12-31");
  assert.ok(dates.includes("2024-02-29"));
  assert.ok(weeks.every((week) => week.length === 7));
});
