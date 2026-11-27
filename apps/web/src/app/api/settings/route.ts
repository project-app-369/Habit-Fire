import { updateSettingsSchema } from "@habit-fire/core";
import { updateSettings } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { parseBody, requireUser, route } from "@/server/http";

export const PATCH = route(async (req) => {
  const user = await requireUser();
  const input = await parseBody(req, updateSettingsSchema);
  return { user: await updateSettings(getDb(), user.id, input) };
});
