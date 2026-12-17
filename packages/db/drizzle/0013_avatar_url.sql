-- Profile picture: an https link (from the signed-in account) or a small data: image the user picked. Null = initials.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "avatar_url" text;
