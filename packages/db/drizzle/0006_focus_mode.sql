ALTER TABLE "habits" ADD COLUMN "color" text;--> statement-breakpoint
UPDATE "habits" h SET "color" = (ARRAY['#ff8a3d','#3d9bff','#34c27a','#a86bff','#f5b014','#ff6fa8','#1fb8b0','#6c6cff','#ff5d5d','#8bbf2f'])[((r.n - 1) % 10) + 1]
FROM (SELECT "id", row_number() OVER (PARTITION BY "user_id" ORDER BY "created_at", "id") AS n FROM "habits") r
WHERE h."id" = r."id";--> statement-breakpoint
CREATE TABLE "mood_checkins" (
	"user_id" uuid NOT NULL,
	"logical_date" date NOT NULL,
	"mood" integer NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mood_checkins_user_id_logical_date_pk" PRIMARY KEY("user_id","logical_date")
);
--> statement-breakpoint
ALTER TABLE "mood_checkins" ADD CONSTRAINT "mood_checkins_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
