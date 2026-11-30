import { withRewardBalance } from "@/server/reward-balance";
import { habitProgressSchema } from "@habit-fire/core";
import { recordHabitProgress } from "@habit-fire/db";
import { getDb } from "@/server/db";
import {
  idParam,
  parseBody,
  requireUser,
  route,
  type IdParams,
} from "@/server/http";

export const POST = route<IdParams>(async (req, ctx) => {
  const user = await requireUser();
  const { delta } = await parseBody(req, habitProgressSchema);
  return withRewardBalance(
    recordHabitProgress(getDb(), user.id, await idParam(ctx), delta),
    user.id,
  );
});
