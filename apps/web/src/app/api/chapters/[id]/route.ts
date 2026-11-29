import { updateChapterSchema } from "@habit-fire/core";
import { closeChapter, updateChapter } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { idParam, parseBody, requireUser, route, type IdParams } from "@/server/http";

export const PATCH = route<IdParams>(async (req, ctx) => {
  const user = await requireUser();
  const input = await parseBody(req, updateChapterSchema);
  return { chapter: await updateChapter(getDb(), user.id, await idParam(ctx), input) };
});

/** Closes the chapter early without a reward. */
export const DELETE = route<IdParams>(async (_req, ctx) => {
  const user = await requireUser();
  await closeChapter(getDb(), user.id, await idParam(ctx));
});
