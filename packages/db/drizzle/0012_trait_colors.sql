-- Users can pick their own colour per trait in Settings; empty = built-in colours.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "trait_colors" jsonb DEFAULT '{}'::jsonb NOT NULL;
