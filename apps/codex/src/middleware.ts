import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_PATHS = ["/profile", "/login", "/manifest.webmanifest", "/sw.js", "/icon.svg", "/offline"];

/** Sends visitors without a session cookie to the login page. The API checks sessions itself. */
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/api") || pathname.startsWith("/ascend/") || pathname.startsWith("/_next") || PUBLIC_PATHS.includes(pathname)) {
    return NextResponse.next();
  }
  if (!req.cookies.get("ascend_session")) {
    const url = req.nextUrl.clone();
    url.pathname = "/profile";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
