import { describe, expect, it } from "vitest";
import { LOCALES, formatters, messagesFor, questTitle, resolveLocale, translateServerMessage, traitName, badgeText, tierName } from "../index.js";
import { en } from "./en.js";
import { vi } from "./vi.js";

/** Every key path in a catalog, with the kind of value it holds. */
function shape(obj: unknown, prefix = ""): string[] {
  if (Array.isArray(obj)) return [`${prefix}[]:${obj.length}`];
  if (obj && typeof obj === "object" && !(obj instanceof RegExp)) {
    return Object.keys(obj)
      .sort()
      .flatMap((k) => shape((obj as Record<string, unknown>)[k], prefix ? `${prefix}.${k}` : k));
  }
  return [`${prefix}:${typeof obj}`];
}

describe("catalogs", () => {
  it("vi has exactly the keys of en (server error maps aside)", () => {
    const strip = (m: typeof en) => ({ ...m, serverErrors: {}, serverErrorPatterns: [] });
    expect(shape(strip(vi))).toEqual(shape(strip(en)));
  });

  it("function messages never need more arguments than English passes", () => {
    const fns = (m: unknown, p = ""): Record<string, number> =>
      m && typeof m === "object"
        ? Object.assign({}, ...Object.entries(m).map(([k, v]) => fns(v, `${p}.${k}`)))
        : typeof m === "function"
          ? { [p]: m.length }
          : {};
    const enArity = fns(en);
    const { serverErrorPatterns: _patterns, ...viMessages } = vi;
    for (const [path, n] of Object.entries(fns(viMessages))) expect(n, path).toBeLessThanOrEqual(enArity[path] ?? -1);
  });

  it("leaves no text empty that English fills", () => {
    const strings = (m: unknown, p = ""): Record<string, string> =>
      typeof m === "string"
        ? { [p]: m }
        : m && typeof m === "object" && !(m instanceof RegExp)
          ? Object.assign({}, ...Object.entries(m).map(([k, v]) => strings(v, `${p}.${k}`)))
          : {};
    const enText = strings(en);
    for (const [path, text] of Object.entries(strings(vi))) if (enText[path]) expect(text.trim(), path).not.toBe("");
  });
});

describe("resolveLocale", () => {
  it("picks the first supported language", () => {
    expect(resolveLocale("vi-VN,vi;q=0.9,en;q=0.8")).toBe("vi");
    expect(resolveLocale(undefined, "fr-FR,en-US;q=0.7")).toBe("en");
    expect(resolveLocale("de", null)).toBe("en");
    expect(resolveLocale("vi_VN")).toBe("vi");
  });
});

describe("translateServerMessage", () => {
  it("translates known English errors and leaves unknown ones as written", () => {
    expect(translateServerMessage("en", "Habit not found")).toBe("Habit not found");
    const vi1 = translateServerMessage("vi", "Habit not found");
    expect(vi1).not.toBe("Habit not found");
    expect(translateServerMessage("vi", "Some brand new error")).toBe("Some brand new error");
  });
});

describe("helpers", () => {
  it("names traits, tiers, badges and quests per language", () => {
    expect(traitName(messagesFor("en"), "fitness")).toBe("Physical fitness");
    expect(traitName(messagesFor("vi"), "fitness")).not.toBe("Physical fitness");
    expect(tierName(messagesFor("vi"), 0)).toBe("Tập sự");
    expect(badgeText(messagesFor("en"), { key: "tier:focus:2" }).name).toContain("Focus");
    expect(questTitle(messagesFor("en"), { questType: "daily", metric: { kind: "complete_any" }, targetCount: 3 })).toBe("Get going: complete 3 items");
  });

  it("formats dates in the chosen language", () => {
    expect(formatters("vi").weekday("2026-11-30")).toMatch(/thứ/i);
    expect(formatters("en").weekday("2026-11-30")).toMatch(/Monday|Mon/);
  });
});
