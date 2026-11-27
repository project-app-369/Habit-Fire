import { z } from "zod";

export const difficultyTierSchema = z.enum(["spark", "ember", "flame", "inferno"]);
export const attributeTagSchema = z.enum(["vitality", "focus", "craft", "mind"]);
export const habitTrackingTypeSchema = z.enum(["binary", "counter", "duration"]);
export const timeBucketSchema = z.enum(["morning", "afternoon", "evening", "anytime"]);

export const createHabitSchema = z.object({
  title: z.string().trim().min(1).max(160),
  frequencyRule: z.string().trim().min(1).default("daily"),
  trackingType: habitTrackingTypeSchema.default("binary"),
  targetValue: z.number().int().positive().default(1),
  stokeValue: z.number().int().positive().optional(),
  difficultyTier: difficultyTierSchema.default("ember"),
  attributeTag: attributeTagSchema.default("focus"),
  timeBucket: timeBucketSchema.default("anytime"),
});

export const createTaskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  notes: z.string().max(5000).optional(),
  difficultyTier: difficultyTierSchema.default("ember"),
  attributeTag: attributeTagSchema.default("craft"),
  isMit: z.boolean().default(false),
  dueAt: z.string().datetime().optional(),
  projectId: z.string().uuid().optional(),
});

export const recordCompletionSchema = z.object({
  entityType: z.enum(["habit", "task"]),
  entityId: z.string().uuid(),
  idempotencyKey: z.string().uuid(),
  isStokeFallback: z.boolean().default(false),
  occurredAt: z.string().datetime().optional(),
});

export type CreateHabitInput = z.infer<typeof createHabitSchema>;
export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type RecordCompletionInput = z.infer<typeof recordCompletionSchema>;
