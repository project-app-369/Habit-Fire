import { updateTaskSchema } from "@habit-fire/core";
import { deleteTask, updateTask } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { idParam, parseBody, requireUser, route, type IdParams } from "@/server/http";

export const PATCH = route<IdParams>(async (req, ctx) => {
  const user = await requireUser();
  const input = await parseBody(req, updateTaskSchema);
  return { task: await updateTask(getDb(), user.id, await idParam(ctx), input) };
});

export const DELETE = route<IdParams>(async (_req, ctx) => {
  const user = await requireUser();
  await deleteTask(getDb(), user.id, await idParam(ctx));
});
