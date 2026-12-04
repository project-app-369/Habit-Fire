import { z } from "zod";
import { isValidFrequencyRule } from "./calendar.js";
import { REPEAT_RULES } from "./tasks.js";
import { MAX_TRAITS_PER_ITEM, isTraitKey, type TraitKey } from "./traits.js";

export const effortSchema = z.enum(["easy", "medium", "hard", "intense"]);
export const traitKeySchema = z.custom<TraitKey>((value) => typeof value === "string" && isTraitKey(value));
/** Traits a habit or task trains: 0 to 3, de-duplicated. */
export const traitListSchema = z
  .array(traitKeySchema)
  .max(MAX_TRAITS_PER_ITEM)
  .transform((list) => Array.from(new Set(list)));
export const habitTrackingTypeSchema = z.enum(["binary", "counter", "pomodoro", "duration"]);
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

const habitFields = {
  title: z.string().trim().min(1).max(160),
  notes: z.string().max(5000).nullable(),
  icon: itemIconSchema,
  frequencyRule: frequencyRuleSchema,
  trackingType: habitTrackingTypeSchema,
  targetValue: z.number().int().positive().max(100_000),
  unit: z.string().trim().max(32).nullable(),
  /** Smaller fallback target ("minimum version") that still keeps the streak. */
  minimumValue: z.number().int().positive().max(100_000).nullable(),
  effort: effortSchema,
  traits: traitListSchema,
  timeBucket: timeBucketSchema,
  pomodoroMinutes: z.number().int().min(5).max(120),
  estimatedPomodoros: z.number().int().min(0).max(20),
};

export const createHabitSchema = z
  .object({
    title: habitFields.title,
    notes: habitFields.notes.optional(),
    icon: habitFields.icon.optional(),
    frequencyRule: habitFields.frequencyRule.default("daily"),
    trackingType: habitFields.trackingType.default("binary"),
    targetValue: habitFields.targetValue.default(1),
    unit: habitFields.unit.optional(),
    minimumValue: habitFields.minimumValue.optional(),
    effort: habitFields.effort.default("medium"),
    traits: habitFields.traits.default([]),
    timeBucket: habitFields.timeBucket.default("anytime"),
    pomodoroMinutes: habitFields.pomodoroMinutes.default(25),
    estimatedPomodoros: habitFields.estimatedPomodoros.default(0),
  })
  .refine((h) => h.minimumValue == null || h.minimumValue < h.targetValue || h.trackingType === "binary", {
    message: "The minimum must be smaller than the target",
    path: ["minimumValue"],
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
    isMit: z.boolean(),
    dueAt: z.string().datetime().nullable(),
    projectId: z.string().uuid().nullable(),
    ...taskPlanFields,
  })
  .partial();

/** One finished (or stopped early) focus block, optionally tied to a habit or task. */
export const logFocusSchema = z
  .object({
    entityType: z.enum(["habit", "task"]).optional(),
    entityId: z.string().uuid().optional(),
    plannedSec: z.number().int().min(60).max(4 * 3600),
    durationSec: z.number().int().min(1).max(4 * 3600),
    completed: z.boolean(),
    startedAt: z.string().datetime().optional(),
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

export const habitProgressSchema = z.object({
  delta: z.number().int().min(-100_000).max(100_000),
});

export const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8).max(200),
  displayName: z.string().trim().min(1).max(60),
  timezone: z.string().max(64).optional(),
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
    focusShortMinutes: z.number().int().min(1).max(60),
    focusLongMinutes: z.number().int().min(1).max(120),
    minimalistMode: z.boolean(),
  })
  .partial();

export const purchaseSchema = z.object({ itemKey: z.string().min(1).max(64) });
export const equipPatternSchema = z.object({ itemKey: z.string().min(1).max(64) });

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
