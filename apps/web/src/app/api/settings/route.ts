import { NextResponse } from "next/server";
import { updateSettingsSchema } from "@habit-fire/core";
import { updateSettings } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { parseBody, requireUser, route } from "@/server/http";
import { setLocaleCookie } from "@/server/locale";

export const PATCH = route(async (req) => {
  const user = await requireUser();
  const input = await parseBody(req, updateSettingsSchema);
  const res = NextResponse.json({
    user: await updateSettings(getDb(), user.id, input),
  });
  if (input.locale) setLocaleCookie(res, input.locale);
  return res;
});
