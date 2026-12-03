-- Focus history tells a count-up (Reverse Pomodoro) session from a regular pomodoro; the leaderboard
-- only lists accounts that chose to join it.
ALTER TABLE "focus_sessions" ADD COLUMN IF NOT EXISTS "mode" text DEFAULT 'pomodoro' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "on_leaderboard" boolean DEFAULT false NOT NULL;
