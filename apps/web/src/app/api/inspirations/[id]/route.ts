import { deleteInspiration } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { idParam, requireUser, route, type IdParams } from "@/server/http";

export const DELETE = route<IdParams>(async (_req, ctx) => {
  const user = await requireUser();
  await deleteInspiration(getDb(), user.id, await idParam(ctx));
});
