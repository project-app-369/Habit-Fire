import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type { AttributeXp, QuestMetric, Subtask } from "@habit-fire/core";

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  displayName: text("display_name").notNull(),
  timezone: text("timezone").notNull().default("UTC"),
  dayResetHour: integer("day_reset_hour").notNull().default(4),
  minimalistMode: boolean("minimalist_mode").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const sessions = pgTable(
  "sessions",
  {
    /** SHA-256 of the bearer token; the raw token is only ever held by the client. */
    tokenHash: text("token_hash").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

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
  /** Last logical date whose streak outcome has been settled. */
  lastSettledDate: date("last_settled_date"),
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

export const habits = pgTable(
  "habits",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    /** Emoji the user picked to show before the title; null = no icon. */
    icon: text("icon"),
    frequencyRule: text("frequency_rule").notNull().default("daily"),
    trackingType: text("tracking_type").notNull().default("binary"),
    targetValue: integer("target_value").notNull().default(1),
    stokeValue: integer("stoke_value"),
    difficultyTier: text("difficulty_tier").notNull().default("ember"),
    attributeTag: text("attribute_tag").notNull().default("focus"),
    timeBucket: text("time_bucket").notNull().default("anytime"),
    currentHabitStreak: integer("current_habit_streak").notNull().default(0),
    isArchived: boolean("is_archived").notNull().default(false),
    /** Length of one focus block (pomodoro) for this habit. */
    pomodoroMinutes: integer("pomodoro_minutes").notNull().default(25),
    /** Daily focus goal in pomodoros (0 = no goal). */
    estimatedPomodoros: integer("estimated_pomodoros").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("habits_user_idx").on(t.userId)],
);

/** Running value of counter/duration habits for one logical day. */
export const habitDayProgress = pgTable(
  "habit_day_progress",
  {
    habitId: uuid("habit_id")
      .notNull()
      .references(() => habits.id, { onDelete: "cascade" }),
    logicalDate: date("logical_date").notNull(),
    value: integer("value").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.habitId, t.logicalDate] })],
);

export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    /** Emoji the user picked to show before the title; null = no icon. */
    icon: text("icon"),
    notes: text("notes"),
    status: text("status").notNull().default("inbox"),
    difficultyTier: text("difficulty_tier").notNull().default("ember"),
    attributeTag: text("attribute_tag").notNull().default("craft"),
    isMit: boolean("is_mit").notNull().default(false),
    dueAt: timestamp("due_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    /** Logical date the task was completed on (for daily ratios). */
    completedOn: date("completed_on"),
    /** 0 none, 1 low, 2 medium, 3 high. */
    priority: integer("priority").notNull().default(0),
    estimatedPomodoros: integer("estimated_pomodoros").notNull().default(0),
    completedPomodoros: integer("completed_pomodoros").notNull().default(0),
    pomodoroMinutes: integer("pomodoro_minutes").notNull().default(25),
    reminderAt: timestamp("reminder_at", { withTimezone: true }),
    /** "daily" | "weekdays" | "weekly" | "monthly"; completing spawns the next occurrence. */
    repeatRule: text("repeat_rule"),
    /** The task whose completion created this occurrence (lets an undo remove it again). */
    repeatFromId: uuid("repeat_from_id"),
    tags: text("tags").array().notNull().default(sql`'{}'::text[]`),
    subtasks: jsonb("subtasks").$type<Subtask[]>().notNull().default([]),
    lastTouchedAt: timestamp("last_touched_at", { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("tasks_user_status_idx").on(t.userId, t.status)],
);

/** Finished (or stopped early) focus blocks; feeds pomodoro counts and focus time. */
export const focusSessions = pgTable(
  "focus_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    entityType: text("entity_type"), // "habit" | "task" | null (free focus)
    entityId: uuid("entity_id"),
    plannedSec: integer("planned_sec").notNull(),
    durationSec: integer("duration_sec").notNull(),
    /** True when the full block ran; only these count as pomodoros. */
    completed: boolean("completed").notNull(),
    logicalDate: date("logical_date").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    endedAt: timestamp("ended_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("focus_user_date_idx").on(t.userId, t.logicalDate),
    index("focus_entity_idx").on(t.entityType, t.entityId),
  ],
);

export const completionLogs = pgTable(
  "completion_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    entityType: text("entity_type").notNull(), // "habit" | "task"
    entityId: uuid("entity_id").notNull(),
    attributeTag: text("attribute_tag").notNull(),
    isMit: boolean("is_mit").notNull().default(false),
    logicalDate: date("logical_date").notNull(),
    idempotencyKey: uuid("idempotency_key").notNull(),
    xpAwarded: integer("xp_awarded").notNull(),
    sparksAwarded: integer("sparks_awarded").notNull(),
    multiplierApplied: real("multiplier_applied").notNull().default(1.0),
    isStokeFallback: boolean("is_stoke_fallback").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("completion_idempotency_idx").on(t.userId, t.idempotencyKey),
    /** One completion per entity per logical day. */
    uniqueIndex("completion_entity_day_idx").on(t.entityType, t.entityId, t.logicalDate),
    index("completion_user_date_idx").on(t.userId, t.logicalDate),
  ],
);

/** One row per settled (or in-progress) logical day; feeds the streak and heatmap. */
export const dailyFlames = pgTable(
  "daily_flames",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    logicalDate: date("logical_date").notNull(),
    dueCount: integer("due_count").notNull(),
    completedCount: integer("completed_count").notNull(),
    completionRatio: real("completion_ratio").notNull(),
    stage: text("stage").notNull(),
    outcome: text("outcome").notNull(), // lit | shielded | broken | rest
  },
  (t) => [primaryKey({ columns: [t.userId, t.logicalDate] })],
);

export const userQuests = pgTable(
  "user_quests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    questType: text("quest_type").notNull(), // "daily" | "weekly_boss"
    /** Logical date for daily quests, week-start date for weekly bosses. */
    periodKey: date("period_key").notNull(),
    title: text("title").notNull(),
    metric: jsonb("metric").$type<QuestMetric>().notNull(),
    targetCount: integer("target_count").notNull(),
    progressCount: integer("progress_count").notNull().default(0),
    rewardXp: integer("reward_xp").notNull(),
    rewardSparks: integer("reward_sparks").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => [index("quests_user_period_idx").on(t.userId, t.questType, t.periodKey)],
);

export const inventoryItems = pgTable(
  "inventory_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    itemKey: text("item_key").notNull(),
    category: text("category").notNull(), // "flame_skin" | "shield" | "soundscape"
    quantity: integer("quantity").notNull().default(1),
    acquiredAt: timestamp("acquired_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("inventory_user_item_idx").on(t.userId, t.itemKey)],
);

export const achievements = pgTable(
  "achievements",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    unlockedAt: timestamp("unlocked_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.key] })],
);
