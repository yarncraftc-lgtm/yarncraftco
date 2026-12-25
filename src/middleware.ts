import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";

export async function middleware(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;

  // Prevent search engines from indexing parameterized filter/search URLs
  if (
    (pathname === "/" || pathname === "/shop") &&
    (searchParams.has("tag") || searchParams.has("q") || searchParams.has("favorites"))
  ) {
    const response = NextResponse.next();
    response.headers.set("X-Robots-Tag", "noindex, follow");
    return response;
  }

  if (pathname.startsWith("/admin") || pathname.startsWith("/api/admin")) {
    const token = await getToken({
      req: request,
      secret: process.env.NEXTAUTH_SECRET,
    });

    if (!token) {
      if (pathname.startsWith("/api/admin")) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      const loginUrl = new URL("/", request.url);
      loginUrl.searchParams.set("auth", "signin");
      loginUrl.searchParams.set("callbackUrl", pathname);
      return NextResponse.redirect(loginUrl);
    }

    const isStaffOrAdmin = token.role === "ADMIN" || token.role === "STAFF";
    if (!isStaffOrAdmin) {
      if (pathname.startsWith("/api/admin")) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      return NextResponse.redirect(new URL("/account", request.url));
    }

    if (
      (pathname.startsWith("/admin/settings") ||
        pathname.startsWith("/admin/customers") ||
        pathname.startsWith("/admin/blog") ||
        pathname.startsWith("/admin/reviews") ||
        pathname.startsWith("/api/admin/settings") ||
        pathname.startsWith("/api/admin/products") ||
        pathname.startsWith("/api/admin/customers") ||
        pathname.startsWith("/api/admin/blog") ||
        pathname.startsWith("/api/admin/reviews") ||
        pathname.startsWith("/api/admin/media") ||
        pathname.startsWith("/api/admin/upload")) &&
      token.role !== "ADMIN"
    ) {
      if (pathname.startsWith("/api/admin")) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      return NextResponse.redirect(new URL("/admin", request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/shop", "/admin/:path*", "/api/admin/:path*"],
};
