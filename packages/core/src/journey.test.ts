import { describe, expect, it } from "vitest";
import {
  journeyCommandSchema,
  JOURNEY_STAGES,
  normalizeJourneyDocument,
  newJourney,
  transitionJourney,
  type JourneyDocument,
} from "./journey.js";

const now = new Date("2026-11-29T03:00:00Z");
function document(): JourneyDocument {
  return { chapter: newJourney(now), history: [] };
}
const evidence = { completions: 20, steadyDays: 7 };
describe("development cycle", () => {
  it("starts with aspiration and an honest empty plan", () => {
    expect(document().chapter).toMatchObject({
      number: 1,
      stage: "aspiration",
      achievedAt: null,
      returns: [],
    });
  });
  it("requires an identity and traits before inspiration", () => {
    const doc = document();
    doc.chapter.stage = "aspiration";
    expect(() =>
      transitionJourney(doc, { action: "advance", version: 0 }, evidence, now),
    ).toThrow("identity");
    doc.chapter.plan.identity = "A patient learner";
    doc.chapter.plan.traits = ["knowledge"];
    expect(
      transitionJourney(doc, { action: "advance", version: 0 }, evidence, now)
        .chapter.stage,
    ).toBe("inspiration");
  });
  it("requires a reason and a small step before discipline", () => {
    const doc = document();
    doc.chapter.stage = "motivation";
    expect(() =>
      transitionJourney(doc, { action: "advance", version: 0 }, evidence, now),
    ).toThrow("reason");
  });
  it("does not call planning persistence", () => {
    const doc = document();
    doc.chapter.stage = "discipline";
    expect(() =>
      transitionJourney(
        doc,
        { action: "advance", version: 0 },
        { completions: 0, steadyDays: 0 },
        now,
      ),
    ).toThrow("Complete");
  });
  it("allows a reset and requires a future minimum return plan", () => {
    const doc = transitionJourney(
      document(),
      { action: "recover", version: 0 },
      evidence,
      now,
    );
    expect(doc.chapter.stage).toBe("recovery");
    expect(() =>
      transitionJourney(doc, { action: "resume", version: 1 }, evidence, now),
    ).toThrow("recovery action");
    doc.chapter.plan.minimum = "Read one page";
    doc.chapter.plan.returnAt = "2026-11-30T03:00:00Z";
    const resumed = transitionJourney(
      doc,
      { action: "resume", version: 1 },
      evidence,
      now,
    );
    expect(resumed.chapter.stage).toBe("discipline");
    expect(resumed.chapter.returns).toHaveLength(1);
    expect(doc.chapter.returns).toHaveLength(0);
  });
  it("opens achievement review after the action goal, without a removed acceleration gate", () => {
    const doc = document();
    doc.chapter.stage = "persistence";
    expect(() =>
      transitionJourney(
        doc,
        { action: "advance", version: 0 },
        { completions: 19, steadyDays: 6 },
        now,
      ),
    ).toThrow("target");
    expect(
      transitionJourney(doc, { action: "advance", version: 0 }, evidence, now)
        .chapter.stage,
    ).toBe("achievement");
  });
  it("requires actual completions for achievement, including from recovery", () => {
    const doc = document();
    doc.chapter.stage = "recovery";
    doc.chapter.plan.identity = "Learner";
    doc.chapter.plan.traits = ["knowledge"];
    expect(() =>
      transitionJourney(
        doc,
        {
          action: "achieve",
          version: 0,
          review: "I built a reading practice.",
        },
        { completions: 19, steadyDays: 7 },
        now,
      ),
    ).toThrow("target");
    const achieved = transitionJourney(
      doc,
      { action: "achieve", version: 0, review: "I built a reading practice." },
      evidence,
      now,
    );
    expect(achieved.chapter.achievedAt).toBe(now.toISOString());
    expect(() =>
      transitionJourney(
        achieved,
        { action: "recover", version: 1 },
        evidence,
        now,
      ),
    ).toThrow("complete");
    const next = transitionJourney(
      achieved,
      { action: "next", version: 1 },
      evidence,
      now,
    );
    expect(next.chapter).toMatchObject({ number: 2, stage: "aspiration" });
    expect(next.history[0]?.review).toContain("reading");
  });
  it("rejects unsafe images, duplicate traits and empty reviews", () => {
    const plan = newJourney(now).plan;
    expect(
      journeyCommandSchema.safeParse({
        action: "save",
        version: 0,
        plan: {
          ...plan,
          inspirations: [
            { quote: "", roleModel: "", imageUrl: "javascript:alert(1)" },
          ],
        },
      }).success,
    ).toBe(false);
    expect(
      journeyCommandSchema.safeParse({
        action: "save",
        version: 0,
        plan: { ...plan, traits: ["focus", "focus"] },
      }).success,
    ).toBe(false);
    expect(
      journeyCommandSchema.safeParse({
        action: "achieve",
        version: 0,
        review: "",
      }).success,
    ).toBe(false);
  });

  it("exposes exactly seven ordered stages and requires an inspiration before motivation", () => {
    expect(JOURNEY_STAGES.map((s) => s.key)).toEqual([
      "aspiration",
      "inspiration",
      "motivation",
      "discipline",
      "persistence",
      "recovery",
      "achievement",
    ]);
    const doc = document();
    doc.chapter.stage = "inspiration";
    expect(() =>
      transitionJourney(doc, { action: "advance", version: 0 }, evidence, now),
    ).toThrow("inspiration");
    doc.chapter.plan.inspirations = [
      { quote: "Start small", roleModel: "", imageUrl: "" },
    ];
    expect(
      transitionJourney(doc, { action: "advance", version: 0 }, evidence, now)
        .chapter.stage,
    ).toBe("motivation");
  });

  it("normalizes legacy active and archived stages without mutating their plans or reviews", () => {
    const doc = document();
    doc.chapter.plan.challenge = "An existing challenge";
    const legacy = {
      chapter: { ...doc.chapter, stage: "resilience" },
      history: [
        {
          ...doc.chapter,
          number: 0,
          stage: "acceleration",
          review: "Saved review",
        },
      ],
    } as unknown as JourneyDocument;
    const migrated = normalizeJourneyDocument(legacy);
    expect(migrated.chapter.stage).toBe("recovery");
    expect(migrated.history[0]?.stage).toBe("persistence");
    expect(migrated.history[0]?.review).toBe("Saved review");
    expect(migrated.chapter.plan.challenge).toBe("An existing challenge");
    expect(legacy.chapter.stage as string).toBe("resilience");
  });
});
