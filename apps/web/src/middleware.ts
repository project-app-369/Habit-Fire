import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_PATHS = ["/manifest.webmanifest", "/sw.js", "/icon.svg", "/offline"];

/**
 * No sign-in screen in this edition: a visitor without a session cookie is handed a demo session
 * and lands on the page they asked for. The API checks sessions itself.
 */
export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (pathname.startsWith("/api") || pathname.startsWith("/_next") || PUBLIC_PATHS.includes(pathname)) {
    return NextResponse.next();
  }
  if (pathname === "/login") {
    const url = req.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url);
  }
  if (!req.cookies.get("hf_session")) {
    const url = req.nextUrl.clone();
    url.pathname = "/api/auth/demo";
    url.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|sounds/).*)"],
};
