CREATE TABLE "chapters" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"title" text NOT NULL,
	"identity" text DEFAULT '' NOT NULL,
	"why" text DEFAULT '' NOT NULL,
	"focus_traits" text[] DEFAULT '{}'::text[] NOT NULL,
	"goal_kind" text NOT NULL,
	"goal_trait" text,
	"goal_target" integer NOT NULL,
	"baseline" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"started_on" date NOT NULL,
	"due_on" date,
	"completed_on" date,
	"review" jsonb,
	"start_levels" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"end_levels" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "inspirations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" text DEFAULT 'quote' NOT NULL,
	"text" text NOT NULL,
	"author" text,
	"image_url" text,
	"traits" text[] DEFAULT '{}'::text[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "habits" ADD COLUMN "leveled_up_on" date;--> statement-breakpoint
ALTER TABLE "player_profiles" ADD COLUMN "comebacks" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "player_profiles" ADD COLUMN "last_comeback_on" date;--> statement-breakpoint
ALTER TABLE "chapters" ADD CONSTRAINT "chapters_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inspirations" ADD CONSTRAINT "inspirations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "chapters_user_idx" ON "chapters" USING btree ("user_id","status");--> statement-breakpoint
CREATE INDEX "inspirations_user_idx" ON "inspirations" USING btree ("user_id");