ALTER TABLE "chapters" ADD COLUMN IF NOT EXISTS "self_now" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "chapters" ADD COLUMN IF NOT EXISTS "want" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "chapters" ADD COLUMN IF NOT EXISTS "number" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "chapters" ADD COLUMN IF NOT EXISTS "template_key" text;--> statement-breakpoint
ALTER TABLE "chapters" ADD COLUMN IF NOT EXISTS "length_days" integer;--> statement-breakpoint
ALTER TABLE "chapters" ADD COLUMN IF NOT EXISTS "criteria" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "chapters" ADD COLUMN IF NOT EXISTS "reflection" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "player_profiles" ADD COLUMN IF NOT EXISTS "last_open_on" date;--> statement-breakpoint
ALTER TABLE "player_profiles" ADD COLUMN IF NOT EXISTS "reason_away_days" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
UPDATE "chapters" c SET "number" = n.rn FROM (SELECT "id", row_number() OVER (PARTITION BY "user_id" ORDER BY "created_at") AS rn FROM "chapters") n WHERE c."id" = n."id";
