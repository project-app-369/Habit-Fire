import {
  boolean,
  date,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { AttributeXp } from "@habit-fire/core";

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull().unique(),
  displayName: text("display_name").notNull(),
  timezone: text("timezone").notNull().default("UTC"),
  dayResetHour: integer("day_reset_hour").notNull().default(4),
  minimalistMode: boolean("minimalist_mode").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const playerProfiles = pgTable("player_profiles", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  totalXp: integer("total_xp").notNull().default(0),
  level: integer("level").notNull().default(1),
  sparksBalance: integer("sparks_balance").notNull().default(0),
  currentStreak: integer("current_streak").notNull().default(0),
  longestStreak: integer("longest_streak").notNull().default(0),
  streakShields: integer("streak_shields").notNull().default(1),
  activeFlameSkin: text("active_flame_skin").notNull().default("classic_ember"),
  attributeXp: jsonb("attribute_xp")
    .$type<AttributeXp>()
    .notNull()
    .default({ vitality: 0, focus: 0, craft: 0, mind: 0 }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const projects = pgTable("projects", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  colorHex: text("color_hex").notNull().default("#FF6B2C"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const habits = pgTable("habits", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  frequencyRule: text("frequency_rule").notNull().default("daily"),
  trackingType: text("tracking_type").notNull().default("binary"),
  targetValue: integer("target_value").notNull().default(1),
  stokeValue: integer("stoke_value"),
  difficultyTier: text("difficulty_tier").notNull().default("ember"),
  attributeTag: text("attribute_tag").notNull().default("focus"),
  timeBucket: text("time_bucket").notNull().default("anytime"),
  currentHabitStreak: integer("current_habit_streak").notNull().default(0),
  isArchived: boolean("is_archived").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const tasks = pgTable("tasks", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  notes: text("notes"),
  status: text("status").notNull().default("inbox"),
  difficultyTier: text("difficulty_tier").notNull().default("ember"),
  attributeTag: text("attribute_tag").notNull().default("craft"),
  isMit: boolean("is_mit").notNull().default(false),
  dueAt: timestamp("due_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  lastTouchedAt: timestamp("last_touched_at", { withTimezone: true }).defaultNow().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const completionLogs = pgTable(
  "completion_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    entityType: text("entity_type").notNull(), // "habit" | "task"
    entityId: uuid("entity_id").notNull(),
    logicalDate: date("logical_date").notNull(),
    idempotencyKey: uuid("idempotency_key").notNull(),
    xpAwarded: integer("xp_awarded").notNull(),
    sparksAwarded: integer("sparks_awarded").notNull(),
    multiplierApplied: real("multiplier_applied").notNull().default(1.0),
    isStokeFallback: boolean("is_stoke_fallback").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("completion_idempotency_idx").on(table.userId, table.idempotencyKey)],
);

export const userQuests = pgTable("user_quests", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  questType: text("quest_type").notNull(), // "daily" | "weekly_boss"
  title: text("title").notNull(),
  targetCount: integer("target_count").notNull(),
  progressCount: integer("progress_count").notNull().default(0),
  rewardXp: integer("reward_xp").notNull(),
  rewardSparks: integer("reward_sparks").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
});

export const inventoryItems = pgTable("inventory_items", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  itemKey: text("item_key").notNull(),
  category: text("category").notNull(), // "flame_skin" | "shield" | "soundscape"
  quantity: integer("quantity").notNull().default(1),
  acquiredAt: timestamp("acquired_at", { withTimezone: true }).defaultNow().notNull(),
});
