-- The habit "minimum version" (smaller fallback target, half reward) was removed from the full edition.
ALTER TABLE "habits" DROP COLUMN IF EXISTS "minimum_value";--> statement-breakpoint
ALTER TABLE "completion_logs" DROP COLUMN IF EXISTS "is_minimum";
