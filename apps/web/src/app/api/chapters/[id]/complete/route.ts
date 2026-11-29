import { completeChapterSchema } from "@habit-fire/core";
import { completeChapter } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { idParam, parseBody, requireUser, route, type IdParams } from "@/server/http";

export const POST = route<IdParams>(async (req, ctx) => {
  const user = await requireUser();
  const review = await parseBody(req, completeChapterSchema);
  return completeChapter(getDb(), user.id, await idParam(ctx), review);
});
