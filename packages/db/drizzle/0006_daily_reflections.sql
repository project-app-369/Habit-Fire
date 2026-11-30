CREATE TABLE "daily_reflections" (
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "day" date NOT NULL,
  "mood" integer NOT NULL CHECK ("mood" BETWEEN 1 AND 7),
  "satisfied" boolean NOT NULL,
  "note" text NOT NULL DEFAULT '',
  "outcome" jsonb NOT NULL,
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  PRIMARY KEY ("user_id", "day")
);
