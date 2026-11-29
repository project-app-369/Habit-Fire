import { createChapterSchema } from "@habit-fire/core";
import { createChapter } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { parseBody, requireUser, route } from "@/server/http";

export const POST = route(async (req) => {
  const user = await requireUser();
  const input = await parseBody(req, createChapterSchema);
  return { chapter: await createChapter(getDb(), user.id, input) };
});
