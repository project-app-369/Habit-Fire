import { getHabitHistory } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { requireUser, route } from "@/server/http";

export const GET = route(async (req) => {
  const user = await requireUser();
  const query = new URL(req.url).searchParams;
  return getHabitHistory(getDb(), user.id, query.get("from") ?? undefined, query.get("to") ?? undefined);
});
