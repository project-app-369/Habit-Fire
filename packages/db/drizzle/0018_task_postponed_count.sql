-- How often a task's due day was moved later: feeds the cold-stone procrastination score.
ALTER TABLE "tasks" ADD COLUMN IF NOT EXISTS "postponed_count" integer DEFAULT 0 NOT NULL;
