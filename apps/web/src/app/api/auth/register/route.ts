import { NextResponse } from "next/server";
import { registerSchema } from "@habit-fire/core";
import { registerUser } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { parseBody, route } from "@/server/http";
import { setSessionCookie } from "@/server/session";
import { setLocaleCookie } from "@/server/locale";

export const POST = route(async (req) => {
  const input = await parseBody(req, registerSchema);
  const { user, token, expiresAt } = await registerUser(getDb(), input);
  const res = NextResponse.json({ user, token, expiresAt });
  setSessionCookie(res, token, expiresAt);
  setLocaleCookie(res, user.locale);
  return res;
});
