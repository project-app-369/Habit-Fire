import { habitDaySchema } from "@habit-fire/core";
import { setHabitDay } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { idParam, parseBody, requireUser, route, type IdParams } from "@/server/http";

/** Sets one day of a habit (today or a past day, never a future one): done, or the day's value. */
export const POST = route<IdParams>(async (req, ctx) => {
  const user = await requireUser();
  const { date, done, value } = await parseBody(req, habitDaySchema);
  return setHabitDay(getDb(), user.id, await idParam(ctx), date, { done, value });
});
