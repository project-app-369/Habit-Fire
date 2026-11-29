import { describe, expect, it } from "vitest";
import {
  journeyCommandSchema,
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
  it("starts with inspiration and an honest empty plan", () => {
    expect(document().chapter).toMatchObject({
      number: 1,
      stage: "inspiration",
      achievedAt: null,
      returns: [],
    });
  });
  it("requires an identity and traits before motivation", () => {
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
    ).toBe("motivation");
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
    expect(doc.chapter.stage).toBe("resilience");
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
  it("gates acceleration on seven steady days and a chosen challenge", () => {
    const doc = document();
    doc.chapter.stage = "persistence";
    doc.chapter.plan.challenge = "Five more minutes";
    expect(() =>
      transitionJourney(
        doc,
        { action: "advance", version: 0 },
        { completions: 20, steadyDays: 6 },
        now,
      ),
    ).toThrow("seven");
    expect(
      transitionJourney(doc, { action: "advance", version: 0 }, evidence, now)
        .chapter.stage,
    ).toBe("acceleration");
  });
  it("requires actual completions for achievement, including from recovery", () => {
    const doc = document();
    doc.chapter.stage = "resilience";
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
    expect(next.chapter).toMatchObject({ number: 2, stage: "inspiration" });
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
});
