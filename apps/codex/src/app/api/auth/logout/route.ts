import { NextResponse } from "next/server";
import { logoutSession } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { readToken, route, SESSION_COOKIE } from "@/server/http";

export const POST = route(async () => {
  const token = await readToken();
  if (token) await logoutSession(getDb(), token);
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(SESSION_COOKIE);
  return res;
});
