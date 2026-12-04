ALTER TABLE "users" ADD COLUMN "codex_focus_short_minutes" integer DEFAULT 5 NOT NULL;
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "codex_focus_long_minutes" integer DEFAULT 20 NOT NULL;
--> statement-breakpoint
ALTER TABLE "habits" ADD COLUMN "codex_counter_target" integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
ALTER TABLE "habits" ADD COLUMN "codex_pomodoro_target" integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
ALTER TABLE "habit_day_progress" ADD COLUMN "codex_pomodoros" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
UPDATE "habits" SET "codex_counter_target" = "target_value" WHERE "tracking_type" IN ('counter','duration');
--> statement-breakpoint
UPDATE "habits" SET "codex_pomodoro_target" = "target_value" WHERE "tracking_type" = 'pomodoro';
--> statement-breakpoint
UPDATE "habit_day_progress" AS p SET "codex_pomodoros" = p."value", "value" = 0 FROM "habits" AS h WHERE p."habit_id" = h."id" AND h."tracking_type" = 'pomodoro';
