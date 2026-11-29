import { equipPatternSchema } from "@habit-fire/core";
import { equipPattern } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { parseBody, requireUser, route } from "@/server/http";

export const POST = route(async (req) => {
  const user = await requireUser();
  const { itemKey } = await parseBody(req, equipPatternSchema);
  return equipPattern(getDb(), user.id, itemKey);
});
