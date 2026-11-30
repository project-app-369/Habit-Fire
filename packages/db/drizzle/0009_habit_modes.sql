ALTER TABLE "habits" ADD COLUMN IF NOT EXISTS "unit" text;--> statement-breakpoint
-- Duration habits become counters in minutes: values and history stay exactly as they were.
UPDATE "habits" SET "tracking_type" = 'counter', "unit" = coalesce("unit", 'min') WHERE "tracking_type" = 'duration';
