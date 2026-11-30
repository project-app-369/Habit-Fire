import { NextResponse, type NextRequest } from "next/server";
import { startDemoSession } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { setSessionCookie } from "@/server/session";
import { setLocaleCookie } from "@/server/locale";

export const dynamic = "force-dynamic";

/** No sign-in in this edition: open a demo session and go straight back to the page that was asked for. */
export async function GET(req: NextRequest) {
  const next = req.nextUrl.searchParams.get("next") ?? "/";
  const safe = next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/api/") && next !== "/login" ? next : "/";
  const { user, token, expiresAt } = await startDemoSession(getDb());
  // Keep the host the visitor typed (127.0.0.1 vs localhost) so the cookie lands where they browse.
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const proto = req.headers.get("x-forwarded-proto") ?? req.nextUrl.protocol.replace(":", "");
  const res = NextResponse.redirect(new URL(safe, host ? `${proto}://${host}` : req.nextUrl.origin));
  setSessionCookie(res, token, expiresAt);
  setLocaleCookie(res, user.locale);
  return res;
}
