import { rekindleTask } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { idParam, requireUser, route, type IdParams } from "@/server/http";

export const POST = route<IdParams>(async (_req, ctx) => {
  const user = await requireUser();
  return { task: await rekindleTask(getDb(), user.id, await idParam(ctx)) };
});
