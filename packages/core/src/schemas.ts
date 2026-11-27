import { z } from "zod";
import { isValidFrequencyRule } from "./calendar.js";

export const difficultyTierSchema = z.enum(["spark", "ember", "flame", "inferno"]);
export const attributeTagSchema = z.enum(["vitality", "focus", "craft", "mind"]);
export const habitTrackingTypeSchema = z.enum(["binary", "counter", "duration"]);
export const timeBucketSchema = z.enum(["morning", "afternoon", "evening", "anytime"]);
export const taskStatusSchema = z.enum(["inbox", "today", "scheduled", "completed", "extinguished"]);

export const frequencyRuleSchema = z
  .string()
  .trim()
  .toLowerCase()
  .refine(isValidFrequencyRule, { message: 'Use "daily" or "days:mon,wed,fri"' });

const habitFields = {
  title: z.string().trim().min(1).max(160),
  frequencyRule: frequencyRuleSchema,
  trackingType: habitTrackingTypeSchema,
  targetValue: z.number().int().positive().max(100_000),
  stokeValue: z.number().int().positive().max(100_000).nullable(),
  difficultyTier: difficultyTierSchema,
  attributeTag: attributeTagSchema,
  timeBucket: timeBucketSchema,
};

export const createHabitSchema = z
  .object({
    title: habitFields.title,
    frequencyRule: habitFields.frequencyRule.default("daily"),
    trackingType: habitFields.trackingType.default("binary"),
    targetValue: habitFields.targetValue.default(1),
    stokeValue: habitFields.stokeValue.optional(),
    difficultyTier: habitFields.difficultyTier.default("ember"),
    attributeTag: habitFields.attributeTag.default("focus"),
    timeBucket: habitFields.timeBucket.default("anytime"),
  })
  .refine((h) => h.stokeValue == null || h.stokeValue < h.targetValue || h.trackingType === "binary", {
    message: "Stoke value must be smaller than the target",
    path: ["stokeValue"],
  });

export const updateHabitSchema = z
  .object({ ...habitFields, isArchived: z.boolean() })
  .partial();

export const createTaskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  notes: z.string().max(5000).optional(),
  status: z.enum(["inbox", "today", "scheduled"]).default("inbox"),
  difficultyTier: difficultyTierSchema.default("ember"),
  attributeTag: attributeTagSchema.default("craft"),
  isMit: z.boolean().default(false),
  dueAt: z.string().datetime().optional(),
  projectId: z.string().uuid().optional(),
});

export const updateTaskSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    notes: z.string().max(5000).nullable(),
    status: z.enum(["inbox", "today", "scheduled"]),
    difficultyTier: difficultyTierSchema,
    attributeTag: attributeTagSchema,
    isMit: z.boolean(),
    dueAt: z.string().datetime().nullable(),
    projectId: z.string().uuid().nullable(),
  })
  .partial();

export const createProjectSchema = z.object({
  name: z.string().trim().min(1).max(80),
  colorHex: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default("#FF6B2C"),
});

export const recordCompletionSchema = z.object({
  entityType: z.enum(["habit", "task"]),
  entityId: z.string().uuid(),
  idempotencyKey: z.string().uuid(),
  isStokeFallback: z.boolean().default(false),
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
    minimalistMode: z.boolean(),
  })
  .partial();

export const purchaseSchema = z.object({ itemKey: z.string().min(1).max(64) });
export const equipSkinSchema = z.object({ itemKey: z.string().min(1).max(64) });

export type CreateHabitInput = z.infer<typeof createHabitSchema>;
export type UpdateHabitInput = z.infer<typeof updateHabitSchema>;
export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type RecordCompletionInput = z.infer<typeof recordCompletionSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
