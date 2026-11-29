-- Personal traits replace the RPG attributes, flame stages, flame skins and weekly bosses.
-- Old attribute tags map onto traits: vitality -> fitness, focus -> focus, craft -> creativity, mind -> knowledge.
-- Old difficulty tiers map onto effort: spark -> easy, ember -> medium, flame -> hard, inferno -> intense.

-- ---------- habits ----------
ALTER TABLE "habits" ADD COLUMN "traits" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
UPDATE "habits" SET "traits" = ARRAY[CASE "attribute_tag" WHEN 'vitality' THEN 'fitness' WHEN 'craft' THEN 'creativity' WHEN 'mind' THEN 'knowledge' ELSE 'focus' END];--> statement-breakpoint
ALTER TABLE "habits" DROP COLUMN "attribute_tag";--> statement-breakpoint
ALTER TABLE "habits" RENAME COLUMN "difficulty_tier" TO "effort";--> statement-breakpoint
UPDATE "habits" SET "effort" = CASE "effort" WHEN 'spark' THEN 'easy' WHEN 'flame' THEN 'hard' WHEN 'inferno' THEN 'intense' ELSE 'medium' END;--> statement-breakpoint
ALTER TABLE "habits" ALTER COLUMN "effort" SET DEFAULT 'medium';--> statement-breakpoint
ALTER TABLE "habits" RENAME COLUMN "stoke_value" TO "minimum_value";--> statement-breakpoint

-- ---------- tasks ----------
ALTER TABLE "tasks" ADD COLUMN "traits" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
UPDATE "tasks" SET "traits" = ARRAY[CASE "attribute_tag" WHEN 'vitality' THEN 'fitness' WHEN 'craft' THEN 'creativity' WHEN 'mind' THEN 'knowledge' ELSE 'focus' END];--> statement-breakpoint
ALTER TABLE "tasks" DROP COLUMN "attribute_tag";--> statement-breakpoint
ALTER TABLE "tasks" RENAME COLUMN "difficulty_tier" TO "effort";--> statement-breakpoint
UPDATE "tasks" SET "effort" = CASE "effort" WHEN 'spark' THEN 'easy' WHEN 'flame' THEN 'hard' WHEN 'inferno' THEN 'intense' ELSE 'medium' END;--> statement-breakpoint
ALTER TABLE "tasks" ALTER COLUMN "effort" SET DEFAULT 'medium';--> statement-breakpoint

-- ---------- completion log ----------
ALTER TABLE "completion_logs" ADD COLUMN "traits" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "completion_logs" ADD COLUMN "trait_xp" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
UPDATE "completion_logs" SET
  "traits" = ARRAY[CASE "attribute_tag" WHEN 'vitality' THEN 'fitness' WHEN 'craft' THEN 'creativity' WHEN 'mind' THEN 'knowledge' ELSE 'focus' END],
  "trait_xp" = jsonb_build_object(CASE "attribute_tag" WHEN 'vitality' THEN 'fitness' WHEN 'craft' THEN 'creativity' WHEN 'mind' THEN 'knowledge' ELSE 'focus' END, "xp_awarded");--> statement-breakpoint
ALTER TABLE "completion_logs" DROP COLUMN "attribute_tag";--> statement-breakpoint
ALTER TABLE "completion_logs" RENAME COLUMN "sparks_awarded" TO "coins_awarded";--> statement-breakpoint
ALTER TABLE "completion_logs" RENAME COLUMN "is_stoke_fallback" TO "is_minimum";--> statement-breakpoint

-- ---------- per-trait progress ----------
CREATE TABLE "trait_progress" (
	"user_id" uuid NOT NULL,
	"trait" text NOT NULL,
	"xp" integer DEFAULT 0 NOT NULL,
	"tier" integer DEFAULT 0 NOT NULL,
	"rewarded_level" integer DEFAULT 1 NOT NULL,
	"evolved_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "trait_progress_user_id_trait_pk" PRIMARY KEY("user_id","trait")
);
--> statement-breakpoint
ALTER TABLE "trait_progress" ADD CONSTRAINT "trait_progress_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
INSERT INTO "trait_progress" ("user_id", "trait", "xp")
  SELECT "user_id", "key", SUM("value")::integer FROM (
    SELECT p."user_id",
      CASE a.key WHEN 'vitality' THEN 'fitness' WHEN 'craft' THEN 'creativity' WHEN 'mind' THEN 'knowledge' ELSE 'focus' END AS "key",
      (a.value)::text::integer AS "value"
    FROM "player_profiles" p, jsonb_each(p."attribute_xp") a
  ) s WHERE "value" > 0 GROUP BY "user_id", "key";--> statement-breakpoint

-- ---------- profile: coins and background pattern ----------
ALTER TABLE "player_profiles" DROP COLUMN "attribute_xp";--> statement-breakpoint
ALTER TABLE "player_profiles" RENAME COLUMN "sparks_balance" TO "coins";--> statement-breakpoint
ALTER TABLE "player_profiles" RENAME COLUMN "active_flame_skin" TO "active_pattern";--> statement-breakpoint
ALTER TABLE "player_profiles" ALTER COLUMN "active_pattern" SET DEFAULT 'plain';--> statement-breakpoint
UPDATE "player_profiles" SET "active_pattern" = 'plain';--> statement-breakpoint

-- ---------- shop inventory: flame skins go, soundscapes are renamed ----------
DELETE FROM "inventory_items" WHERE "category" = 'flame_skin';--> statement-breakpoint
UPDATE "inventory_items" SET "item_key" = 'soft_rain' WHERE "item_key" = 'forge_rain';--> statement-breakpoint
UPDATE "inventory_items" SET "item_key" = 'brown_noise' WHERE "item_key" = 'crackling_hearth';--> statement-breakpoint
INSERT INTO "inventory_items" ("user_id", "item_key", "category") SELECT "id", 'plain', 'pattern' FROM "users" ON CONFLICT DO NOTHING;--> statement-breakpoint

-- ---------- daily records (was daily_flames) ----------
ALTER TABLE "daily_flames" RENAME TO "daily_records";--> statement-breakpoint
ALTER TABLE "daily_records" RENAME CONSTRAINT "daily_flames_user_id_logical_date_pk" TO "daily_records_user_id_logical_date_pk";--> statement-breakpoint
ALTER TABLE "daily_records" RENAME CONSTRAINT "daily_flames_user_id_users_id_fk" TO "daily_records_user_id_users_id_fk";--> statement-breakpoint
ALTER TABLE "daily_records" RENAME COLUMN "stage" TO "rhythm";--> statement-breakpoint
UPDATE "daily_records" SET "rhythm" = CASE "rhythm" WHEN 'cold_ash' THEN 'none' WHEN 'spark' THEN 'started' WHEN 'ember' THEN 'steady' WHEN 'blaze' THEN 'strong' WHEN 'inferno' THEN 'complete' ELSE "rhythm" END;--> statement-breakpoint
UPDATE "daily_records" SET "outcome" = 'kept' WHERE "outcome" = 'lit';--> statement-breakpoint

-- ---------- quests: weekly boss becomes the weekly challenge ----------
ALTER TABLE "user_quests" RENAME COLUMN "reward_sparks" TO "reward_coins";--> statement-breakpoint
UPDATE "user_quests" SET "quest_type" = 'weekly' WHERE "quest_type" = 'weekly_boss';--> statement-breakpoint
UPDATE "user_quests" SET "metric" = jsonb_build_object('kind', 'complete_trait', 'trait',
  CASE "metric"->>'attribute' WHEN 'vitality' THEN 'fitness' WHEN 'craft' THEN 'creativity' WHEN 'mind' THEN 'knowledge' ELSE 'focus' END)
  WHERE "metric"->>'kind' = 'complete_attribute';--> statement-breakpoint

-- ---------- badges (was achievements) ----------
ALTER TABLE "achievements" RENAME TO "badges";--> statement-breakpoint
ALTER TABLE "badges" RENAME CONSTRAINT "achievements_user_id_key_pk" TO "badges_user_id_key_pk";--> statement-breakpoint
ALTER TABLE "badges" RENAME CONSTRAINT "achievements_user_id_users_id_fk" TO "badges_user_id_users_id_fk";--> statement-breakpoint
UPDATE "badges" SET "key" = CASE "key" WHEN 'first_spark' THEN 'first_step' WHEN 'inferno_1' THEN 'complete_1' WHEN 'inferno_7' THEN 'complete_7' ELSE "key" END;
