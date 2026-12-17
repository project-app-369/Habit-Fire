import { describe, expect, it } from "vitest";
import { LOCALES } from "./i18n/index.js";
import { DAY_PART_TAGS, QUOTES, QUOTE_TAGS, dayPartForHour, quoteForDate, quoteForMoment, quoteText, quotesByTag } from "./quotes.js";

function isoDays(start: string, count: number): string[] {
  const t0 = Date.parse(`${start}T00:00:00Z`);
  return Array.from({ length: count }, (_, i) => new Date(t0 + i * 86_400_000).toISOString().slice(0, 10));
}

describe("quote pool", () => {
  it("has 60-100 lines with unique ids and text in every language", () => {
    expect(QUOTES.length).toBeGreaterThanOrEqual(60);
    expect(QUOTES.length).toBeLessThanOrEqual(100);
    expect(new Set(QUOTES.map((x) => x.id)).size).toBe(QUOTES.length);
    for (const quote of QUOTES) {
      for (const locale of LOCALES) {
        const text = quote.text[locale];
        expect(text, `${quote.id} ${locale}`).toBeTruthy();
        expect(text.length, `${quote.id} ${locale} is short`).toBeLessThanOrEqual(60);
      }
    }
    expect(new Set(QUOTES.map((x) => x.text.en)).size).toBe(QUOTES.length);
    expect(new Set(QUOTES.map((x) => x.text.vi)).size).toBe(QUOTES.length);
  });

  it("covers every tag", () => {
    for (const tag of QUOTE_TAGS) expect(quotesByTag(tag).length).toBeGreaterThanOrEqual(10);
  });

  it("keeps the original motto as the first line", () => {
    expect(QUOTES[0]!.text.en).toBe("No need to be perfect. Just keep going every day.");
    expect(quoteText(QUOTES[0]!, "vi")).toBe("Không cần hoàn hảo. Chỉ cần bước tiếp mỗi ngày.");
  });
});

describe("quoteForDate", () => {
  it("is deterministic for a date", () => {
    expect(quoteForDate("2026-11-30").id).toBe(quoteForDate("2026-11-30").id);
  });

  it("never shows the same line two days running, across several passes", () => {
    const days = isoDays("2026-01-01", QUOTES.length * 6);
    for (const salt of [0, 7, 123456]) {
      const ids = days.map((d) => quoteForDate(d, { salt }).id);
      for (let i = 1; i < ids.length; i++) expect(ids[i], days[i]).not.toBe(ids[i - 1]);
    }
  });

  it("shows every line once per pass", () => {
    const n = QUOTES.length;
    const firstDay = Math.ceil(Date.UTC(2026, 0, 1) / 86_400_000 / n) * n; // start of a pass
    const start = new Date(firstDay * 86_400_000).toISOString().slice(0, 10);
    const ids = isoDays(start, n).map((d) => quoteForDate(d).id);
    expect(new Set(ids).size).toBe(n);
  });

  it("gives different people different orders with a salt", () => {
    const days = isoDays("2026-03-01", 14);
    const a = days.map((d) => quoteForDate(d, { salt: 1 }).id).join();
    const b = days.map((d) => quoteForDate(d, { salt: 2 }).id).join();
    expect(a).not.toBe(b);
  });

  it("works with a tiny custom pool", () => {
    const pool = QUOTES.slice(0, 2);
    const ids = isoDays("2026-05-01", 20).map((d) => quoteForDate(d, { pool }).id);
    for (let i = 1; i < ids.length; i++) expect(ids[i]).not.toBe(ids[i - 1]);
  });
});

describe("quoteForMoment", () => {
  it("maps hours to parts of the day", () => {
    expect([4, 5, 10, 11, 16, 17, 21, 22, 23, 0].map(dayPartForHour)).toEqual([
      "night", "morning", "morning", "afternoon", "afternoon", "evening", "evening", "night", "night", "night",
    ]);
  });

  it("draws from tags that fit the hour and is stable for a date and part", () => {
    for (const [hour, part] of [[8, "morning"], [14, "afternoon"], [19, "evening"], [23, "night"]] as const) {
      const q = quoteForMoment("2026-12-06", hour);
      expect(DAY_PART_TAGS[part]).toContain(q.tag);
      expect(quoteForMoment("2026-12-06", hour).id).toBe(q.id);
    }
  });
});
