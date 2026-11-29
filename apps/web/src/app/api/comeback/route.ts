import { comebackSchema } from "@habit-fire/core";
import { scheduleComeback } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { parseBody, requireUser, route } from "@/server/http";

export const POST = route(async (req) => {
  const user = await requireUser();
  const { habitId, inDays } = await parseBody(req, comebackSchema);
  return { task: await scheduleComeback(getDb(), user.id, habitId, inDays) };
});
