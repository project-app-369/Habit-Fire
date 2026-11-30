import { z } from "zod";
import { isTraitKey, type TraitKey } from "./traits.js";

export const JOURNEY_STAGES = [
  {
    key: "aspiration",
    title: "Aspiration",
    hint: "Name the person you want to become and the traits you will practise.",
  },
  {
    key: "inspiration",
    title: "Inspiration",
    hint: "Collect the images, words and people that move you.",
  },
  {
    key: "motivation",
    title: "Motivation",
    hint: "Remember why. Make the next step small enough to start.",
  },
  {
    key: "discipline",
    title: "Discipline",
    hint: "Keep a quiet appointment with your tasks, habits and focus.",
  },
  {
    key: "persistence",
    title: "Perseverance",
    hint: "Notice the work that accumulates, including every return.",
  },
  {
    key: "recovery",
    title: "Recovery",
    hint: "A missed day is an invitation to return, not a verdict.",
  },
  {
    key: "achievement",
    title: "Achievement",
    hint: "Celebrate the evidence, reflect, and begin another chapter.",
  },
] as const;
export type JourneyStage = (typeof JOURNEY_STAGES)[number]["key"];
const safeImage = z
  .string()
  .max(2000)
  .refine((v) => !v || /^https:\/\//i.test(v), "Use an HTTPS image URL");
export const journeyPlanSchema = z.object({
  title: z.string().trim().min(1).max(120),
  identity: z.string().trim().max(500),
  why: z.string().trim().max(1000),
  nextStep: z.string().trim().max(300),
  minimum: z.string().trim().max(300),
  returnAt: z.string().datetime({ offset: true }).nullable(),
  challenge: z.string().trim().max(300),
  traits: z
    .array(z.custom<TraitKey>((value) => typeof value === "string" && isTraitKey(value)))
    .max(3)
    .refine((v) => new Set(v).size === v.length),
  target: z.number().int().min(1).max(1000),
  inspirations: z
    .array(
      z.object({
        quote: z.string().trim().max(1000),
        roleModel: z.string().trim().max(160),
        imageUrl: safeImage,
      }),
    )
    .max(12),
});
export type JourneyPlan = z.infer<typeof journeyPlanSchema>;
export type JourneyChapter = {
  number: number;
  stage: JourneyStage;
  plan: JourneyPlan;
  startedAt: string;
  achievedAt: string | null;
  review: string;
  returns: string[];
};
export type JourneyDocument = {
  chapter: JourneyChapter;
  history: JourneyChapter[];
};
/** Read existing chapters without losing plans, reviews or action evidence. */
export function normalizeJourneyDocument(
  doc: JourneyDocument,
): JourneyDocument {
  const normalize = (chapter: JourneyChapter): JourneyChapter => {
    const legacyStage = chapter.stage as string;
    const stage =
      legacyStage === "resilience"
        ? "recovery"
        : legacyStage === "acceleration"
          ? "persistence"
          : JOURNEY_STAGES.some((s) => s.key === legacyStage)
            ? chapter.stage
            : "aspiration";
    return { ...chapter, stage };
  };
  return {
    chapter: normalize(doc.chapter),
    history: doc.history.map(normalize),
  };
}
export const journeyCommandSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("save"),
    version: z.number().int().nonnegative(),
    plan: journeyPlanSchema,
  }),
  z.object({
    action: z.enum(["advance", "recover", "resume", "next"]),
    version: z.number().int().nonnegative(),
  }),
  z.object({
    action: z.literal("achieve"),
    version: z.number().int().nonnegative(),
    review: z.string().trim().min(10).max(2000),
  }),
]);
export type JourneyCommand = z.infer<typeof journeyCommandSchema>;
export function newJourney(now = new Date(), number = 1): JourneyChapter {
  return {
    number,
    stage: "aspiration",
    startedAt: now.toISOString(),
    achievedAt: null,
    review: "",
    returns: [],
    plan: {
      title: `Chapter ${number}`,
      identity: "",
      why: "",
      nextStep: "",
      minimum: "",
      returnAt: null,
      challenge: "",
      traits: [],
      target: 20,
      inspirations: [],
    },
  };
}
export function transitionJourney(
  doc: JourneyDocument,
  command: JourneyCommand,
  evidence: { completions: number; steadyDays: number },
  now = new Date(),
): JourneyDocument {
  doc = normalizeJourneyDocument(doc);
  const chapter: JourneyChapter = {
    ...doc.chapter,
    plan: { ...doc.chapter.plan },
    returns: [...doc.chapter.returns],
  };
  const fail = (message: string): never => {
    throw new Error(message);
  };
  if (command.action === "next") {
    if (!chapter.achievedAt) fail("Finish and review this chapter first.");
    return {
      chapter: newJourney(now, chapter.number + 1),
      history: [...doc.history, chapter].slice(-50),
    };
  }
  if (chapter.achievedAt)
    fail("This chapter is complete. Begin a new chapter to make changes.");
  if (command.action === "save") chapter.plan = command.plan;
  else if (command.action === "recover") chapter.stage = "recovery";
  else if (command.action === "resume") {
    if (chapter.stage !== "recovery") fail("Recovery is not active.");
    if (
      !chapter.plan.minimum ||
      !chapter.plan.returnAt ||
      Date.parse(chapter.plan.returnAt) <= now.getTime()
    )
      fail("Choose a recovery action and a future return time.");
    chapter.returns.push(now.toISOString());
    chapter.stage = "discipline";
  } else if (command.action === "achieve") {
    if (
      !chapter.plan.identity ||
      !chapter.plan.traits.length ||
      evidence.completions < chapter.plan.target
    )
      fail(
        "Reach your action target with linked traits before reviewing your goal.",
      );
    chapter.stage = "achievement";
    chapter.achievedAt = now.toISOString();
    chapter.review = command.review;
  } else {
    const next: Partial<Record<JourneyStage, JourneyStage>> = {
      aspiration: "inspiration",
      inspiration: "motivation",
      motivation: "discipline",
      discipline: "persistence",
      persistence: "achievement",
    };
    const stage = next[chapter.stage];
    if (!stage) fail("Use the recovery plan or goal review to continue.");
    if (
      chapter.stage === "inspiration" &&
      !chapter.plan.inspirations.some(
        (item) => item.quote || item.roleModel || item.imageUrl,
      )
    )
      fail("Save an inspiration before continuing.");
    if (
      chapter.stage === "aspiration" &&
      (!chapter.plan.identity || !chapter.plan.traits.length)
    )
      fail("Describe your identity and select at least one trait.");
    if (
      chapter.stage === "motivation" &&
      (!chapter.plan.why || !chapter.plan.nextStep)
    )
      fail("Add your reason and one small next step.");
    if (chapter.stage === "discipline" && !evidence.completions)
      fail("Complete a linked task or habit to build your first evidence.");
    if (stage === "achievement" && evidence.completions < chapter.plan.target)
      fail(
        "Reach your action target with linked traits before reviewing your goal.",
      );
    chapter.stage = stage!;
  }
  return { ...doc, chapter };
}
