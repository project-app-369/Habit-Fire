const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(
  path.join(root, "src/lib/i18n/catalog.ts"),
  "utf8",
);
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const exportsBox = {};
vm.runInNewContext(compiled, { exports: exportsBox });
const { translate, messages } = exportsBox;

test("both UI languages cover navigation, traits and recovery", () => {
  assert.equal(translate("Tasks", "vi"), "Nhiệm vụ");
  assert.equal(translate("Kiến thức", "en"), "Knowledge");
  assert.equal(translate("Hành trình", "en"), "Journey");
  assert.equal(translate("I need a reset", "vi"), "Tôi cần phục hồi");
});
test("Vietnamese input is normalized without corrupting accent marks", () => {
  assert.equal(translate("Hành trình".normalize("NFD"), "en"), "Journey");
  assert.equal(translate("  Save changes  ", "vi"), "  Lưu thay đổi  ");
});
test("interpolation preserves user-authored names and replacement characters", () => {
  const name = "Đọc sách $& <b>English</b>";
  assert.equal(translate('Delete "{name}"?', "vi", { name }), `Xóa "${name}"?`);
  assert.equal(
    translate('Add task to "{name}"', "vi", { name }),
    `Thêm nhiệm vụ vào "${name}"`,
  );
});
test("unrecognized user content and empty text are preserved", () => {
  const text = "Học lập trình và đọc 20 trang mỗi ngày";
  assert.equal(translate(text, "en"), text);
  assert.equal(translate("", "en"), "");
  assert.equal(translate("s", "vi"), "");
});
test("built-in generated copy localizes counts without rewriting identifiers", () => {
  assert.equal(
    translate("Get going: complete 3 items", "vi"),
    "Khởi động: hoàn thành 3 hành động",
  );
  assert.equal(
    translate('Add task to "Project English"', "vi"),
    'Thêm nhiệm vụ vào "Project English"',
  );
});
test("source keys are unique and translations have matching placeholders", () => {
  const keys = messages.map(([key]) => key);
  assert.equal(new Set(keys).size, keys.length);
  for (const [en, vi] of messages) {
    assert.deepEqual(
      [...en.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort(),
      [...vi.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort(),
      en,
    );
    assert.ok(!en.includes("\uFFFD") && !vi.includes("\uFFFD"), en);
  }
});
test("local WOFF2 faces exist and explicitly cover Vietnamese and combining marks", () => {
  const css = fs.readFileSync(path.join(root, "src/app/fonts.css"), "utf8");
  assert.match(css, /U\+1EA0-1EF9/);
  assert.match(css, /U\+0300-0301/);
  assert.ok(!/https?:\/\//.test(css));
  const urls = [...css.matchAll(/url\(([^)]+)\)/g)].map((m) =>
    m[1].replace(/["']/g, ""),
  );
  assert.equal(urls.length, 15);
  for (const url of urls) {
    assert.ok(url.startsWith("/ascend/fonts/"));
    const font = fs.readFileSync(path.join(root, "public", url));
    assert.equal(font.toString("ascii", 0, 4), "wOF2", url);
  }
});
