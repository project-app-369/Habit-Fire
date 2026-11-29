import { moodSchema } from "@habit-fire/core";
import { getTodayMood, setMood } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { parseBody, requireUser, route } from "@/server/http";

export const dynamic = "force-dynamic";

/** Today's mood check-in (null before the first one). */
export const GET = route(async () => {
  const user = await requireUser();
  return getTodayMood(getDb(), user.id);
});

export const POST = route(async (req) => {
  const user = await requireUser();
  const { mood } = await parseBody(req, moodSchema);
  return setMood(getDb(), user.id, mood);
});
