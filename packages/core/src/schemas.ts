import { z } from "zod";
import { isValidFrequencyRule } from "./calendar.js";
import { MAX_BREAK_MINUTES, MAX_LONG_BREAK_MINUTES, MIN_BREAK_MINUTES, MIN_LONG_BREAK_MINUTES, REPEAT_RULES } from "./tasks.js";
import { MAX_TRAITS_PER_ITEM, TRAIT_KEYS } from "./traits.js";
import { LOCALES } from "./i18n/index.js";
import { CRITERION_KINDS, MAX_CRITERIA, clampTarget, type CriterionKind } from "./chapters.js";

export const effortSchema = z.enum(["easy", "medium", "hard", "intense"]);
export const traitKeySchema = z.enum(TRAIT_KEYS);
/** Traits a habit or task trains: 0 to 3, de-duplicated. */
export const traitListSchema = z
  .array(traitKeySchema)
  .max(MAX_TRAITS_PER_ITEM)
  .transform((list) => Array.from(new Set(list)));
/** User-made trait types on a habit or task (custom_traits ids); their base traits go in `traits`. */
export const customTraitListSchema = z
  .array(z.string().uuid())
  .max(MAX_TRAITS_PER_ITEM)
  .transform((list) => Array.from(new Set(list)));
const HEX = /^#[0-9a-fA-F]{6}$/;
/** A trait type the user makes from the "+" in the trait picker. */
export const createCustomTraitSchema = z.object({
  name: z.string().trim().min(1).max(40),
  icon: z.string().trim().min(1).max(40),
  color: z.string().regex(HEX),
  baseTrait: z.enum(TRAIT_KEYS),
});
export const updateCustomTraitSchema = createCustomTraitSchema.partial();
/**
 * How a habit is completed: binary (yes / no), counter (a value against a target, in `unit`) or
 * pomodoro (a number of focus blocks of `pomodoroMinutes` each; the target is the block count).
 */
export const habitTrackingTypeSchema = z.enum(["binary", "counter", "pomodoro"]);
/** Unit shown after a counter habit's value ("glasses", "km"); empty clears it. */
export const habitUnitSchema = z
  .string()
  .trim()
  .max(16)
  .nullable()
  .transform((v) => (v ? v : null));
export const timeBucketSchema = z.enum(["morning", "afternoon", "evening", "anytime"]);
export const taskStatusSchema = z.enum(["inbox", "today", "scheduled", "completed", "extinguished"]);

export const frequencyRuleSchema = z
  .string()
  .trim()
  .toLowerCase()
  .refine(isValidFrequencyRule, { message: 'Use "daily" or "days:mon,wed,fri"' });

/** User-chosen emoji shown before a habit/task title. Empty string or null clears it. */
export const itemIconSchema = z
  .string()
  .trim()
  .max(16)
  .nullable()
  .transform((v) => (v ? v : null));

/** Habit colour as "#rrggbb"; null falls back to the palette. */
export const habitColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/)
  .nullable()
  .transform((v) => (v ? v.toLowerCase() : null));

const habitFields = {
  title: z.string().trim().min(1).max(160),
  icon: itemIconSchema,
  color: habitColorSchema,
  frequencyRule: frequencyRuleSchema,
  trackingType: habitTrackingTypeSchema,
  targetValue: z.number().int().positive().max(100_000),
  unit: habitUnitSchema,
  /** Smaller fallback target ("minimum version") that still keeps the streak. */
  minimumValue: z.number().int().positive().max(100_000).nullable(),
  effort: effortSchema,
  traits: traitListSchema,
  customTraits: customTraitListSchema,
  timeBucket: timeBucketSchema,
  pomodoroMinutes: z.number().int().min(5).max(120),
  estimatedPomodoros: z.number().int().min(0).max(20),
};

export const createHabitSchema = z
  .object({
    title: habitFields.title,
    icon: habitFields.icon.optional(),
    color: habitFields.color.optional(),
    frequencyRule: habitFields.frequencyRule.default("daily"),
    trackingType: habitFields.trackingType.default("binary"),
    targetValue: habitFields.targetValue.default(1),
    unit: habitFields.unit.optional(),
    minimumValue: habitFields.minimumValue.optional(),
    effort: habitFields.effort.default("medium"),
    traits: habitFields.traits.default([]),
    customTraits: habitFields.customTraits.default([]),
    timeBucket: habitFields.timeBucket.default("anytime"),
    pomodoroMinutes: habitFields.pomodoroMinutes.default(25),
    estimatedPomodoros: habitFields.estimatedPomodoros.default(0),
  })
  .refine((h) => h.minimumValue == null || h.minimumValue < h.targetValue || h.trackingType === "binary", {
    message: "The minimum must be smaller than the target",
    path: ["minimumValue"],
  })
  .refine((h) => h.trackingType !== "pomodoro" || h.targetValue <= 24, {
    message: "At most 24 pomodoros a day",
    path: ["targetValue"],
  });

export const updateHabitSchema = z
  .object({ ...habitFields, isArchived: z.boolean() })
  .partial();

export const taskPrioritySchema = z.number().int().min(0).max(3);
export const repeatRuleSchema = z.enum(REPEAT_RULES);
export const subtaskSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().trim().min(1).max(200),
  done: z.boolean(),
});
const taskTagsSchema = z
  .array(z.string().trim().toLowerCase().min(1).max(30))
  .max(10)
  .transform((tags) => Array.from(new Set(tags)));

/** Planning fields shared by create and update: priority, pomodoro estimate, reminder, repeat, checklist, tags. */
const taskPlanFields = {
  priority: taskPrioritySchema,
  estimatedPomodoros: z.number().int().min(0).max(50),
  pomodoroMinutes: z.number().int().min(5).max(120),
  reminderAt: z.string().datetime().nullable(),
  repeatRule: repeatRuleSchema.nullable(),
  tags: taskTagsSchema,
  subtasks: z.array(subtaskSchema).max(50),
};

export const createTaskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  icon: itemIconSchema.optional(),
  notes: z.string().max(5000).optional(),
  status: z.enum(["inbox", "today", "scheduled"]).default("inbox"),
  effort: effortSchema.default("medium"),
  traits: traitListSchema.default([]),
  customTraits: customTraitListSchema.default([]),
  isMit: z.boolean().default(false),
  dueAt: z.string().datetime().optional(),
  projectId: z.string().uuid().optional(),
  priority: taskPlanFields.priority.default(0),
  estimatedPomodoros: taskPlanFields.estimatedPomodoros.default(0),
  pomodoroMinutes: taskPlanFields.pomodoroMinutes.default(25),
  reminderAt: z.string().datetime().optional(),
  repeatRule: repeatRuleSchema.optional(),
  tags: taskTagsSchema.default([]),
  subtasks: taskPlanFields.subtasks.default([]),
});

export const updateTaskSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    icon: itemIconSchema,
    notes: z.string().max(5000).nullable(),
    status: z.enum(["inbox", "today", "scheduled"]),
    effort: effortSchema,
    traits: traitListSchema,
    customTraits: customTraitListSchema,
    isMit: z.boolean(),
    dueAt: z.string().datetime().nullable(),
    projectId: z.string().uuid().nullable(),
    ...taskPlanFields,
  })
  .partial();

/** One finished (or stopped early) focus block, optionally tied to a habit or task. */
export const FOCUS_MODES = ["pomodoro", "countup"] as const;
export type FocusMode = (typeof FOCUS_MODES)[number];

export const logFocusSchema = z
  .object({
    entityType: z.enum(["habit", "task"]).optional(),
    entityId: z.string().uuid().optional(),
    plannedSec: z.number().int().min(60).max(4 * 3600),
    durationSec: z.number().int().min(1).max(4 * 3600),
    completed: z.boolean(),
    startedAt: z.string().datetime().optional(),
    /** "countup" = open-ended session (Reverse Pomodoro); default "pomodoro". */
    mode: z.enum(FOCUS_MODES).optional(),
  })
  .refine((f) => (f.entityType == null) === (f.entityId == null), {
    message: "entityType and entityId go together",
    path: ["entityId"],
  });

export const createProjectSchema = z.object({
  name: z.string().trim().min(1).max(80),
  colorHex: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default("#8B93FF"),
});

export const recordCompletionSchema = z.object({
  entityType: z.enum(["habit", "task"]),
  entityId: z.string().uuid(),
  idempotencyKey: z.string().uuid(),
  isMinimum: z.boolean().default(false),
  occurredAt: z.string().datetime().optional(),
});

/** Counter / pomodoro progress for today: add `delta`, or set the day's `value` outright. */
export const habitProgressSchema = z
  .object({
    delta: z.number().int().min(-100_000).max(100_000).optional(),
    value: z.number().int().min(0).max(100_000).optional(),
  })
  .refine((p) => (p.delta === undefined) !== (p.value === undefined), { message: "Send either delta or value" });

/** One day of a habit, today or earlier: done (binary) and/or the day's value (counter / pomodoro). */
export const habitDaySchema = z
  .object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    done: z.boolean().optional(),
    value: z.number().int().min(0).max(100_000).optional(),
  })
  .refine((p) => p.done !== undefined || p.value !== undefined, { message: "Send done or value" });
export type HabitDayInput = z.infer<typeof habitDaySchema>;

export const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8).max(200),
  displayName: z.string().trim().min(1).max(60),
  timezone: z.string().max(64).optional(),
  locale: z.enum(LOCALES).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(200),
});

export const updateSettingsSchema = z
  .object({
    displayName: z.string().trim().min(1).max(60),
    timezone: z.string().max(64),
    dayResetHour: z.number().int().min(0).max(23),
    minimalistMode: z.boolean(),
    locale: z.enum(LOCALES).nullable(),
    /** Pomodoro break length in minutes (default 5). */
    breakMinutes: z.number().int().min(MIN_BREAK_MINUTES).max(MAX_BREAK_MINUTES),
    /** Long break after every 4th pomodoro, in minutes (default 20). */
    longBreakMinutes: z.number().int().min(MIN_LONG_BREAK_MINUTES).max(MAX_LONG_BREAK_MINUTES),
    /** Own colour per trait as #rrggbb; the whole map is replaced, a trait left out goes back to its built-in colour. */
    traitColors: z.record(z.enum(TRAIT_KEYS), z.string().regex(/^#[0-9a-f]{6}$/i)),
    /** Profile picture: an https link or a small data: image (resized on the device); null = initials. */
    avatarUrl: z
      .string()
      .max(150_000)
      .regex(/^(https:\/\/\S+|data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+)$/)
      .nullable(),
    /** Lists this account's focus time on the leaderboard. */
    onLeaderboard: z.boolean(),
  })
  .partial();

export const purchaseSchema = z.object({ itemKey: z.string().min(1).max(64) });
export const equipPatternSchema = z.object({ itemKey: z.string().min(1).max(64) });

export type CreateCustomTraitInput = z.infer<typeof createCustomTraitSchema>;
export type UpdateCustomTraitInput = z.infer<typeof updateCustomTraitSchema>;
export type CreateHabitInput = z.infer<typeof createHabitSchema>;
export type UpdateHabitInput = z.infer<typeof updateHabitSchema>;
export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type RecordCompletionInput = z.infer<typeof recordCompletionSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type LogFocusInput = z.infer<typeof logFocusSchema>;
export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;

// ---------------------------------------------------------------- growth loop

export const inspirationKindSchema = z.enum(["quote", "image", "person"]);
export const createInspirationSchema = z
  .object({
    kind: inspirationKindSchema,
    text: z.string().trim().min(1).max(400),
    author: z.string().trim().max(120).nullable().default(null).transform((v) => (v ? v : null)),
    imageUrl: z
      .string()
      .trim()
      .max(500)
      .nullable()
      .default(null)
      .transform((v) => (v ? v : null))
      .refine((v) => v === null || /^https:\/\//.test(v), { message: "Image links must start with https://" }),
    traits: traitListSchema.default([]),
  })
  .refine((v) => v.kind !== "image" || v.imageUrl, { message: "Add an image link", path: ["imageUrl"] });

export const chapterGoalKindSchema = z.enum(["trait_level", "trait_tier", "completions", "criteria"]);
export const chapterCriterionSchema = z
  .object({
    id: z.string().trim().min(1).max(40),
    kind: z.enum(CRITERION_KINDS as [CriterionKind, ...CriterionKind[]]),
    target: z.number().int().min(1).max(1500),
    label: z.string().trim().max(160).optional(),
    done: z.boolean().optional(),
  })
  .transform((c) => ({ ...c, target: clampTarget(c.kind, c.target) }))
  .refine((c) => c.kind !== "free" || (c.label ?? "").length > 0, { message: "Write the criterion", path: ["label"] });
const criteriaListSchema = z
  .array(chapterCriterionSchema)
  .max(MAX_CRITERIA)
  .refine((list) => new Set(list.map((c) => c.id)).size === list.length, { message: "Duplicate criterion" });
const answerField = (max: number) => z.string().trim().max(max).default("");
const chapterFields = {
  title: z.string().trim().min(1).max(120),
  /** Who I am now. */
  selfNow: answerField(400),
  /** What I want. */
  want: answerField(400),
  identity: z.string().trim().max(240).default(""),
  why: z.string().trim().max(400).default(""),
  /** Empty = every check-in counts toward a completions goal (the focus edition never asks for traits). */
  focusTraits: z
    .array(traitKeySchema)
    .max(3)
    .default([])
    .transform((list) => Array.from(new Set(list))),
  goalKind: chapterGoalKindSchema,
  goalTrait: traitKeySchema.nullable().default(null),
  goalTarget: z.number().int().min(1).max(1000).default(1),
  dueOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null),
  /** Prefilled chapter this one started from (null = written by the user). */
  templateKey: z.enum(["foundation", "tiny", "system", "deep", "grit"]).nullable().default(null),
  lengthDays: z.number().int().min(1).max(365).nullable().default(null),
  criteria: criteriaListSchema.default([]),
};
export const createChapterSchema = z
  .object(chapterFields)
  .refine((v) => v.goalKind !== "criteria" || v.criteria.length > 0, { message: "Add at least one criterion", path: ["criteria"] })
  .refine((v) => v.goalKind === "completions" || v.goalKind === "criteria" || v.goalTrait, { message: "Pick the trait for this goal", path: ["goalTrait"] })
  .refine((v) => v.goalKind !== "trait_tier" || v.goalTarget <= 5, { message: "Tiers go up to 5", path: ["goalTarget"] });
export const updateChapterSchema = z
  .object({
    title: chapterFields.title,
    selfNow: z.string().trim().max(400),
    want: z.string().trim().max(400),
    identity: z.string().trim().max(240),
    why: z.string().trim().max(400),
    dueOn: chapterFields.dueOn,
    lengthDays: z.number().int().min(1).max(365),
    reflection: z.string().trim().max(2000),
    criteria: criteriaListSchema.refine((l) => l.length > 0, { message: "Add at least one criterion" }),
  })
  .partial();
export const completeChapterSchema = z.object({
  wentWell: z.string().trim().max(1000).default(""),
  hard: z.string().trim().max(1000).default(""),
  carryOver: z.string().trim().max(1000).default(""),
});
export const comebackSchema = z.object({
  habitId: z.string().uuid(),
  /** Days from today to plan the return (1 = tomorrow). */
  inDays: z.number().int().min(1).max(14).default(1),
});

export type CreateInspirationInput = z.infer<typeof createInspirationSchema>;
export type CreateChapterInput = z.infer<typeof createChapterSchema>;
export type UpdateChapterInput = z.infer<typeof updateChapterSchema>;
export type CompleteChapterInput = z.infer<typeof completeChapterSchema>;
export type ComebackInput = z.infer<typeof comebackSchema>;

/** Mood check-in: 1 (awful) to 7 (great). */
export const moodSchema = z.object({ mood: z.number().int().min(1).max(7) });
export type MoodInput = z.infer<typeof moodSchema>;
