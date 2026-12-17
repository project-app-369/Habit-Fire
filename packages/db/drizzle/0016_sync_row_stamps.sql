-- Cloud sync (Minimalism) merges two copies row by row and needs to know which copy of a task, habit or
-- project is newer, and which ones were deleted. Every change now stamps updated_at (trigger, so no
-- service has to remember), and a delete leaves a row in row_tombstones.
ALTER TABLE "tasks" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "habits" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
UPDATE "tasks" SET "updated_at" = coalesce("last_touched_at", "created_at");--> statement-breakpoint
UPDATE "habits" SET "updated_at" = "created_at";--> statement-breakpoint
UPDATE "projects" SET "updated_at" = "created_at";--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "row_tombstones" (
	"table_name" text NOT NULL,
	"row_id" text NOT NULL,
	"deleted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "row_tombstones_table_name_row_id_pk" PRIMARY KEY("table_name","row_id")
);--> statement-breakpoint
CREATE OR REPLACE FUNCTION hf_touch_row() RETURNS trigger AS $$
BEGIN
  IF NEW."updated_at" IS NOT DISTINCT FROM OLD."updated_at" THEN
    NEW."updated_at" := clock_timestamp();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE OR REPLACE FUNCTION hf_tombstone_row() RETURNS trigger AS $$
BEGIN
  INSERT INTO "row_tombstones" ("table_name", "row_id", "deleted_at")
  VALUES (TG_TABLE_NAME, OLD."id"::text, clock_timestamp())
  ON CONFLICT ("table_name", "row_id") DO UPDATE SET "deleted_at" = excluded."deleted_at";
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
DROP TRIGGER IF EXISTS "tasks_touch" ON "tasks";--> statement-breakpoint
CREATE TRIGGER "tasks_touch" BEFORE UPDATE ON "tasks" FOR EACH ROW EXECUTE FUNCTION hf_touch_row();--> statement-breakpoint
DROP TRIGGER IF EXISTS "habits_touch" ON "habits";--> statement-breakpoint
CREATE TRIGGER "habits_touch" BEFORE UPDATE ON "habits" FOR EACH ROW EXECUTE FUNCTION hf_touch_row();--> statement-breakpoint
DROP TRIGGER IF EXISTS "projects_touch" ON "projects";--> statement-breakpoint
CREATE TRIGGER "projects_touch" BEFORE UPDATE ON "projects" FOR EACH ROW EXECUTE FUNCTION hf_touch_row();--> statement-breakpoint
DROP TRIGGER IF EXISTS "tasks_tombstone" ON "tasks";--> statement-breakpoint
CREATE TRIGGER "tasks_tombstone" AFTER DELETE ON "tasks" FOR EACH ROW EXECUTE FUNCTION hf_tombstone_row();--> statement-breakpoint
DROP TRIGGER IF EXISTS "habits_tombstone" ON "habits";--> statement-breakpoint
CREATE TRIGGER "habits_tombstone" AFTER DELETE ON "habits" FOR EACH ROW EXECUTE FUNCTION hf_tombstone_row();--> statement-breakpoint
DROP TRIGGER IF EXISTS "projects_tombstone" ON "projects";--> statement-breakpoint
CREATE TRIGGER "projects_tombstone" AFTER DELETE ON "projects" FOR EACH ROW EXECUTE FUNCTION hf_tombstone_row();
