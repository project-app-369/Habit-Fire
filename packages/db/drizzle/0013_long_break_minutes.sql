-- Long break after every 4th pomodoro; users pick its length (default 20 minutes).
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "long_break_minutes" integer DEFAULT 20 NOT NULL;
