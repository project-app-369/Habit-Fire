import { acceptLevelUp, dismissLevelUp } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { idParam, requireUser, route, type IdParams } from "@/server/http";

export const POST = route<IdParams>(async (_req, ctx) => {
  const user = await requireUser();
  return { habit: await acceptLevelUp(getDb(), user.id, await idParam(ctx)) };
});

/** "Not now": hides the suggestion for the next three weeks. */
export const DELETE = route<IdParams>(async (_req, ctx) => {
  const user = await requireUser();
  await dismissLevelUp(getDb(), user.id, await idParam(ctx));
});
