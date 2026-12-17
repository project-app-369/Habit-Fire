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
import type { ChapterCriterion, QuestMetric, Subtask, TraitXp } from "@habit-fire/core";

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  displayName: text("display_name").notNull(),
  timezone: text("timezone").notNull().default("UTC"),
  dayResetHour: integer("day_reset_hour").notNull().default(4),
  minimalistMode: boolean("minimalist_mode").notNull().default(false),
  /** Interface language ("vi", "en"). Null = follow the browser or device. */
  locale: text("locale"),
  /** Break after each pomodoro, in minutes. */
  breakMinutes: integer("break_minutes").notNull().default(5),
  /** Long break after every 4th pomodoro, in minutes. */
  longBreakMinutes: integer("long_break_minutes").notNull().default(20),
  /** The user's own colour per trait ({ body: "#f87171" }); traits left out keep the built-in colour. */
  traitColors: jsonb("trait_colors").$type<Record<string, string>>().notNull().default({}),
  /** Profile picture: https link (from the signed-in account) or a small data: image. Null = initials. */
  avatarUrl: text("avatar_url"),
  /** Shows this account's focus time on the leaderboard (off until the user joins). */
  onLeaderboard: boolean("on_leaderboard").notNull().default(false),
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
  coins: integer("coins").notNull().default(0),
  currentStreak: integer("current_streak").notNull().default(0),
  longestStreak: integer("longest_streak").notNull().default(0),
  streakShields: integer("streak_shields").notNull().default(1),
  /** Background pattern drawn over the trait gradient (shop item key). */
  activePattern: text("active_pattern").notNull().default("plain"),
  /** Last logical date whose streak outcome has been settled. */
  lastSettledDate: date("last_settled_date"),
  /** Times the user came back after a slip (growth loop Resilience). */
  comebacks: integer("comebacks").notNull().default(0),
  /** Logical date of the latest comeback, so the celebration shows once. */
  lastComebackOn: date("last_comeback_on"),
  /** Last logical day the app was opened (Today loaded). */
  lastOpenOn: date("last_open_on"),
  /** Days away before the latest open, while the "your reason" card waits to be read (0 = none). */
  reasonAwayDays: integer("reason_away_days").notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const projects = pgTable("projects", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  colorHex: text("color_hex").notNull().default("#8B93FF"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  /** Bumped by a trigger on every change (migration 0016); cloud sync keeps the newer row. */
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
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
    /** Colour the habit is drawn in ("#rrggbb"); null = picked from the palette by id. */
    color: text("color"),
    frequencyRule: text("frequency_rule").notNull().default("daily"),
    trackingType: text("tracking_type").notNull().default("binary"),
    /** The active target: counter value to reach, pomodoros that make the day, or 1 (binary). */
    targetValue: integer("target_value").notNull().default(1),
    /**
     * The counter target, kept while the habit is in another mode so switching back restores it.
     * The pomodoro target is kept the same way in `estimatedPomodoros`.
     */
    counterTarget: integer("counter_target").notNull().default(1),
    /** Unit after a counter value ("glasses", "km"); null = plain count. */
    unit: text("unit"),
    /** Smaller fallback target ("minimum version") that still keeps the streak for half reward. */
    minimumValue: integer("minimum_value"),
    effort: text("effort").notNull().default("medium"),
    /** Personal traits this habit trains (0-3 TraitKeys). */
    traits: text("traits").array().notNull().default(sql`'{}'::text[]`),
    /** User-made trait types (custom_traits ids) shown on this habit; their base traits are in `traits`. */
    customTraits: text("custom_traits").array().notNull().default(sql`'{}'::text[]`),
    timeBucket: text("time_bucket").notNull().default("anytime"),
    currentHabitStreak: integer("current_habit_streak").notNull().default(0),
    isArchived: boolean("is_archived").notNull().default(false),
    /** Length of one focus block (pomodoro) for this habit. */
    pomodoroMinutes: integer("pomodoro_minutes").notNull().default(25),
    /** Daily focus goal in pomodoros (0 = no goal). */
    estimatedPomodoros: integer("estimated_pomodoros").notNull().default(0),
    /** Logical date the habit's challenge was last raised (Acceleration). */
    leveledUpOn: date("leveled_up_on"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    /** Bumped by a trigger on every change (migration 0016); cloud sync keeps the newer row. */
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("habits_user_idx").on(t.userId)],
);

/**
 * What a measured habit did on one logical day. The counter count (`value`) and the pomodoros done
 * (`pomodoros`) are separate, so switching a habit between Counter and Pomodoro never mixes them:
 * each mode reads and writes only its own column. See `dayValue` in services/progressValue.ts.
 */
export const habitDayProgress = pgTable(
  "habit_day_progress",
  {
    habitId: uuid("habit_id")
      .notNull()
      .references(() => habits.id, { onDelete: "cascade" }),
    logicalDate: date("logical_date").notNull(),
    /** Counter count for the day. */
    value: integer("value").notNull().default(0),
    /** Pomodoros done for the day (full focus blocks, or set by hand). */
    pomodoros: integer("pomodoros").notNull().default(0),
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
    effort: text("effort").notNull().default("medium"),
    /** Personal traits this task trains (0-3 TraitKeys). */
    traits: text("traits").array().notNull().default(sql`'{}'::text[]`),
    /** User-made trait types (custom_traits ids) shown on this task; their base traits are in `traits`. */
    customTraits: text("custom_traits").array().notNull().default(sql`'{}'::text[]`),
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
    /** Times the due day was moved later (feeds the cold-stone procrastination score). */
    postponedCount: integer("postponed_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    /** Bumped by a trigger on every change (migration 0016); cloud sync keeps the newer row. */
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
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
    /** "pomodoro" (counts down a set length) or "countup" (open-ended, Reverse Pomodoro). */
    mode: text("mode").notNull().default("pomodoro"),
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
    /** Traits the item trained at completion time, and the XP each received. */
    traits: text("traits").array().notNull().default(sql`'{}'::text[]`),
    traitXp: jsonb("trait_xp").$type<TraitXp>().notNull().default({}),
    isMit: boolean("is_mit").notNull().default(false),
    logicalDate: date("logical_date").notNull(),
    idempotencyKey: uuid("idempotency_key").notNull(),
    xpAwarded: integer("xp_awarded").notNull(),
    coinsAwarded: integer("coins_awarded").notNull(),
    multiplierApplied: real("multiplier_applied").notNull().default(1.0),
    isMinimum: boolean("is_minimum").notNull().default(false),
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
export const dailyRecords = pgTable(
  "daily_records",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    logicalDate: date("logical_date").notNull(),
    dueCount: integer("due_count").notNull(),
    completedCount: integer("completed_count").notNull(),
    completionRatio: real("completion_ratio").notNull(),
    rhythm: text("rhythm").notNull(), // none | started | steady | strong | complete
    outcome: text("outcome").notNull(), // pending | kept | shielded | broken | rest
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
    questType: text("quest_type").notNull(), // "daily" | "weekly"
    /** Logical date for daily quests, week-start date for the weekly challenge. */
    periodKey: date("period_key").notNull(),
    title: text("title").notNull(),
    metric: jsonb("metric").$type<QuestMetric>().notNull(),
    targetCount: integer("target_count").notNull(),
    progressCount: integer("progress_count").notNull().default(0),
    rewardXp: integer("reward_xp").notNull(),
    rewardCoins: integer("reward_coins").notNull(),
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
    category: text("category").notNull(), // "pattern" | "shield" | "soundscape"
    quantity: integer("quantity").notNull().default(1),
    acquiredAt: timestamp("acquired_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("inventory_user_item_idx").on(t.userId, t.itemKey)],
);

/** Badges the user has earned (global milestones and trait evolution badges). */
export const badges = pgTable(
  "badges",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    unlockedAt: timestamp("unlocked_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.key] })],
);

/** Cumulative XP and evolution tier per personal trait. */
export const traitProgress = pgTable(
  "trait_progress",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    trait: text("trait").notNull(),
    xp: integer("xp").notNull().default(0),
    /** Evolution tier reached (0 Novice .. 5 Master). Never goes down. */
    tier: integer("tier").notNull().default(0),
    /** Highest visible level already paid a level-up reward (stops undo/redo farming). */
    rewardedLevel: integer("rewarded_level").notNull().default(1),
    evolvedAt: timestamp("evolved_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.trait] })],
);

/**
 * A trait type the user made (the "+" in the trait picker): own name, flat icon and colour,
 * grouped under one of the eight base traits, which receives its XP on the radar.
 */
export const customTraits = pgTable(
  "custom_traits",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** Flat icon key from the icon picker (e.g. "dumbbell"). */
    icon: text("icon").notNull(),
    color: text("color").notNull(),
    baseTrait: text("base_trait").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("custom_traits_user_idx").on(t.userId)],
);

/** Inspiration wall: quotes, image links and role models the user saved. */
export const inspirations = pgTable(
  "inspirations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull().default("quote"), // "quote" | "image" | "person"
    text: text("text").notNull(),
    /** Who said it, or the role model's name. */
    author: text("author"),
    imageUrl: text("image_url"),
    traits: text("traits").array().notNull().default(sql`'{}'::text[]`),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("inspirations_user_idx").on(t.userId)],
);

/** A chapter of growth: who the user is becoming, focus traits and one measurable goal. */
export const chapters = pgTable(
  "chapters",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    /** "I am becoming someone who…" */
    identity: text("identity").notNull().default(""),
    /** Why this matters, shown again on hard days. */
    why: text("why").notNull().default(""),
    /** Setup answers: who I am now, what I want (identity and why above complete the four). */
    selfNow: text("self_now").notNull().default(""),
    want: text("want").notNull().default(""),
    /** Chapter number in the user's journey (1, 2, …); templates cover 1-5. */
    number: integer("number").notNull().default(1),
    /** Prefilled chapter this one started from; null = written by the user. */
    templateKey: text("template_key"),
    lengthDays: integer("length_days"),
    /** Measurable criteria for goalKind "criteria" (ChapterCriterion[]). */
    criteria: jsonb("criteria").$type<ChapterCriterion[]>().notNull().default([]),
    /** A look back written during the chapter (a "reflection" criterion). */
    reflection: text("reflection").notNull().default(""),
    focusTraits: text("focus_traits").array().notNull().default(sql`'{}'::text[]`),
    goalKind: text("goal_kind").notNull(), // ChapterGoalKind
    goalTrait: text("goal_trait"),
    goalTarget: integer("goal_target").notNull(),
    /** Value of the goal metric when the chapter started (completions goals count from here). */
    baseline: integer("baseline").notNull().default(0),
    status: text("status").notNull().default("active"), // "active" | "completed" | "archived"
    startedOn: date("started_on").notNull(),
    dueOn: date("due_on"),
    completedOn: date("completed_on"),
    /** Review written at the end: { wentWell, hard, carryOver }. */
    review: jsonb("review").$type<{ wentWell: string; hard: string; carryOver: string } | null>(),
    /** Trait levels when the chapter started and ended. */
    startLevels: jsonb("start_levels").$type<Record<string, number>>().notNull().default({}),
    endLevels: jsonb("end_levels").$type<Record<string, number> | null>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("chapters_user_idx").on(t.userId, t.status)],
);

/** How the user felt, one check-in per logical day (1 = awful … 7 = great). The last tap wins. */
export const moodCheckins = pgTable(
  "mood_checkins",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    logicalDate: date("logical_date").notNull(),
    mood: integer("mood").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.logicalDate] })],
);

/**
 * Which tasks, habits and projects were deleted and when (filled by a trigger, migration 0016), so a
 * cloud sync can remove them on the other device instead of bringing them back.
 */
export const rowTombstones = pgTable(
  "row_tombstones",
  {
    tableName: text("table_name").notNull(),
    rowId: text("row_id").notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.tableName, t.rowId] })],
);
