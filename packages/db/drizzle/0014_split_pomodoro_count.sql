-- Counter count and pomodoros done are two separate numbers, so switching a habit between Counter and
-- Pomodoro never mixes them. Today's progress of pomodoro habits moves to the new column; each mode
-- also keeps its own target (counter_target; the pomodoro target stays in estimated_pomodoros).
ALTER TABLE "habit_day_progress" ADD COLUMN IF NOT EXISTS "pomodoros" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "habits" ADD COLUMN IF NOT EXISTS "counter_target" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
UPDATE "habit_day_progress" AS p SET "pomodoros" = p."value", "value" = 0 FROM "habits" AS h WHERE h."id" = p."habit_id" AND h."tracking_type" = 'pomodoro' AND p."pomodoros" = 0;--> statement-breakpoint
UPDATE "habits" SET "counter_target" = "target_value" WHERE "tracking_type" = 'counter';--> statement-breakpoint
UPDATE "habits" SET "estimated_pomodoros" = "target_value" WHERE "tracking_type" = 'pomodoro';
