import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_BOOTSTRAP_HEADER, isAdminBootstrapPath } from "@/lib/auth/admin-route-policy";

export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const isAdminApi = pathname === "/api/admin" || pathname.startsWith("/api/admin/");
  const isAdminPage = pathname === "/admin" || pathname.startsWith("/admin/");
  if (!isAdminApi && !isAdminPage) return NextResponse.next();

  const forwardedHeaders = new Headers(request.headers);
  // Never trust a client-supplied bypass marker. Only the path allowlist may set it.
  forwardedHeaders.delete(ADMIN_BOOTSTRAP_HEADER);

  if (isAdminPage && isAdminBootstrapPath(pathname)) {
    forwardedHeaders.set(ADMIN_BOOTSTRAP_HEADER, "1");
    return NextResponse.next({ request: { headers: forwardedHeaders } });
  }

  if (!getSessionCookie(request.headers)) {
    if (isAdminApi) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.redirect(new URL("/admin/login", request.url));
  }

  return NextResponse.next({ request: { headers: forwardedHeaders } });
}

export const config = {
  matcher: ["/admin", "/admin/:path*", "/api/admin", "/api/admin/:path*"],
};
