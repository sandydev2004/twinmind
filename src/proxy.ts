import { NextResponse, type NextRequest } from "next/server";
import { getNeonAuth } from "@/lib/auth/server";
import { isNeonAuthConfigured, isNeonDatabaseConfigured } from "@/lib/env";

const PROTECTED_PREFIXES = ["/dashboard", "/onboarding"];
const ADMIN_LOGIN_PATH = "/admin/login";
const AUTH_PAGES = ["/login", "/signup"];

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const isAdminLogin = pathname === ADMIN_LOGIN_PATH;
  const isAdminProtected =
    !isAdminLogin && (pathname === "/admin" || pathname.startsWith("/admin/"));
  const isProtected = PROTECTED_PREFIXES.some((p) => pathname.startsWith(p));
  const isAuthPage = AUTH_PAGES.some((p) => pathname === p);

  if (!isNeonAuthConfigured() || !isNeonDatabaseConfigured()) {
    if (isAdminProtected) {
      const url = request.nextUrl.clone();
      url.pathname = ADMIN_LOGIN_PATH;
      url.searchParams.set("setup", "required");
      return NextResponse.redirect(url);
    }
    if (isProtected) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("setup", "required");
      return NextResponse.redirect(url);
    }
    return NextResponse.next();
  }

  if (isAdminProtected) {
    const middleware = getNeonAuth().middleware({ loginUrl: ADMIN_LOGIN_PATH });
    return middleware(request);
  }

  if (isProtected) {
    const middleware = getNeonAuth().middleware({ loginUrl: "/login" });
    return middleware(request);
  }

  if (isAuthPage) {
    try {
      const session = await getNeonAuth().getSession();
      if (session?.data?.user) {
        const url = request.nextUrl.clone();
        url.pathname = "/dashboard";
        return NextResponse.redirect(url);
      }
    } catch {
      // Allow user to proceed to login/signup if session check fails
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/onboarding/:path*",
    "/admin/:path*",
    "/login",
    "/signup",
  ],
};
