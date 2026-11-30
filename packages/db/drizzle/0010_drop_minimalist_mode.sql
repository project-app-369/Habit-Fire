-- The minimalist-mode switch was removed from the full edition; the column was never read.
ALTER TABLE "users" DROP COLUMN IF EXISTS "minimalist_mode";
