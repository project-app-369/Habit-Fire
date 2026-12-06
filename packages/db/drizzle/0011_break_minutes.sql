-- Pomodoro break after each session; users pick its length (default 5 minutes).
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "break_minutes" integer DEFAULT 5 NOT NULL;
