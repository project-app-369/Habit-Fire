import { equipSkinSchema } from "@habit-fire/core";
import { equipFlameSkin } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { parseBody, requireUser, route } from "@/server/http";

export const POST = route(async (req) => {
  const user = await requireUser();
  const { itemKey } = await parseBody(req, equipSkinSchema);
  return equipFlameSkin(getDb(), user.id, itemKey);
});
