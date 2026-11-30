-- Trait set v2 (2026-12): Body, Mind, Intellect, Creativity, Connection, Discipline, Healthy living, Career.
-- Old keys fold into the new ones: fitness -> body, energy -> mind, resilience -> discipline,
-- focus -> discipline, knowledge -> intellect, charisma -> connection (core LEGACY_TRAIT_MAP).
-- Also adds user-made trait types (custom_traits), grouped under a base trait for the radar.
-- Written to be safe to run twice (the Minimalism edition ships the same file).

CREATE TABLE IF NOT EXISTS "custom_traits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "public"."users"("id") ON DELETE cascade,
	"name" text NOT NULL,
	"icon" text NOT NULL,
	"color" text NOT NULL,
	"base_trait" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "custom_traits_user_idx" ON "custom_traits" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "habits" ADD COLUMN IF NOT EXISTS "custom_traits" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN IF NOT EXISTS "custom_traits" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint

CREATE OR REPLACE FUNCTION pg_temp.hf_trait(k text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE k WHEN 'fitness' THEN 'body' WHEN 'energy' THEN 'mind' WHEN 'resilience' THEN 'discipline'
    WHEN 'focus' THEN 'discipline' WHEN 'knowledge' THEN 'intellect' WHEN 'charisma' THEN 'connection' ELSE k END
$$;--> statement-breakpoint
-- Map a trait list, keep first-seen order, drop duplicates, at most three.
CREATE OR REPLACE FUNCTION pg_temp.hf_traits(a text[]) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
  SELECT COALESCE((SELECT array_agg(k ORDER BY pos) FROM (
    SELECT k, min(pos) AS pos FROM (SELECT pg_temp.hf_trait(x) AS k, i AS pos FROM unnest(a) WITH ORDINALITY AS u(x, i)) m GROUP BY k ORDER BY min(pos) LIMIT 3
  ) d), '{}'::text[])
$$;--> statement-breakpoint
-- Re-key a {trait: number} object; `how` = 'sum' adds merged values, 'max' keeps the larger.
CREATE OR REPLACE FUNCTION pg_temp.hf_rekey(o jsonb, how text) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
  SELECT COALESCE((SELECT jsonb_object_agg(k, v) FROM (
    SELECT pg_temp.hf_trait(key) AS k, CASE WHEN how = 'max' THEN max(value::numeric) ELSE sum(value::numeric) END AS v
    FROM jsonb_each_text(o) GROUP BY 1
  ) d), '{}'::jsonb)
$$;--> statement-breakpoint

UPDATE "habits" SET "traits" = pg_temp.hf_traits("traits") WHERE "traits" && ARRAY['fitness','energy','resilience','focus','knowledge','charisma'];--> statement-breakpoint
UPDATE "tasks" SET "traits" = pg_temp.hf_traits("traits") WHERE "traits" && ARRAY['fitness','energy','resilience','focus','knowledge','charisma'];--> statement-breakpoint
UPDATE "inspirations" SET "traits" = pg_temp.hf_traits("traits") WHERE "traits" && ARRAY['fitness','energy','resilience','focus','knowledge','charisma'];--> statement-breakpoint
UPDATE "completion_logs" SET "traits" = pg_temp.hf_traits("traits"), "trait_xp" = pg_temp.hf_rekey("trait_xp", 'sum')
  WHERE "traits" && ARRAY['fitness','energy','resilience','focus','knowledge','charisma'];--> statement-breakpoint
UPDATE "chapters" SET
  "focus_traits" = pg_temp.hf_traits("focus_traits"),
  "goal_trait" = pg_temp.hf_trait("goal_trait"),
  "start_levels" = pg_temp.hf_rekey("start_levels", 'max'),
  "end_levels" = CASE WHEN "end_levels" IS NULL THEN NULL ELSE pg_temp.hf_rekey("end_levels", 'max') END;--> statement-breakpoint
UPDATE "user_quests" SET "metric" = jsonb_set("metric", '{trait}', to_jsonb(pg_temp.hf_trait("metric"->>'trait')))
  WHERE "metric"->>'kind' = 'complete_trait';--> statement-breakpoint

-- Per-trait progress: merged traits add their XP and keep the higher tier and rewarded level.
CREATE TEMP TABLE hf_tp AS
  SELECT "user_id", pg_temp.hf_trait("trait") AS "trait", sum("xp")::int AS "xp", max("tier") AS "tier",
    max("rewarded_level") AS "rewarded_level", max("evolved_at") AS "evolved_at", max("updated_at") AS "updated_at"
  FROM "trait_progress" GROUP BY 1, 2;--> statement-breakpoint
DELETE FROM "trait_progress";--> statement-breakpoint
INSERT INTO "trait_progress" ("user_id", "trait", "xp", "tier", "rewarded_level", "evolved_at", "updated_at")
  SELECT "user_id", "trait", "xp", "tier", "rewarded_level", "evolved_at", "updated_at" FROM hf_tp;--> statement-breakpoint
DROP TABLE hf_tp;--> statement-breakpoint

-- Trait badges are keyed tier:<trait>:<n>.
INSERT INTO "badges" ("user_id", "key", "unlocked_at")
  SELECT "user_id", 'tier:' || pg_temp.hf_trait(split_part("key", ':', 2)) || ':' || split_part("key", ':', 3), min("unlocked_at")
  FROM "badges" WHERE "key" LIKE 'tier:%' AND split_part("key", ':', 2) IN ('fitness','energy','resilience','focus','knowledge','charisma')
  GROUP BY 1, 2
  ON CONFLICT DO NOTHING;--> statement-breakpoint
DELETE FROM "badges" WHERE "key" LIKE 'tier:%' AND split_part("key", ':', 2) IN ('fitness','energy','resilience','focus','knowledge','charisma');
