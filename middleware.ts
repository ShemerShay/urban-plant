import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { ADMIN_COOKIE, ADMIN_COOKIE_VALUE } from "@/lib/adminAuth";
import {
  getOperationalOriginForRedirects,
  getPublicShopOrigin,
  getRequestOrigin,
  isAdminPath,
  routes,
} from "@/lib/routes";
import {
  isLocalDevHost,
  isOperationalHostname,
  isPublicShopPath,
  isShopHostname,
  requestHostname,
  SHOP_HOST,
} from "@/lib/siteHosts";

function redirectPreservingPath(
  origin: string,
  pathname: string,
  search: string,
): NextResponse {
  const target = new URL(pathname + search, origin);
  return NextResponse.redirect(target, 302);
}

export function middleware(request: NextRequest) {
  const hostname = requestHostname(request);
  const { pathname, search } = request.nextUrl;

  // Production host split (skip localhost and deploy-preview hosts).
  if (!isLocalDevHost(hostname)) {
    if (isShopHostname(hostname)) {
      // Prefer apex URL when www still reaches the app.
      if (hostname !== SHOP_HOST) {
        return redirectPreservingPath(getPublicShopOrigin(), pathname, search);
      }

      if (pathname === "/" || pathname === "") {
        const url = request.nextUrl.clone();
        url.pathname = routes.shop.index();
        return NextResponse.rewrite(url);
      }

      if (isAdminPath(pathname)) {
        return redirectPreservingPath(
          getOperationalOriginForRedirects(),
          pathname,
          search,
        );
      }
    } else if (isOperationalHostname(hostname) && isPublicShopPath(pathname)) {
      return redirectPreservingPath(getPublicShopOrigin(), pathname, search);
    }
  }

  // Admin auth — same gate as before; only /admin/* (not /admin-login).
  const isAdminAppPath =
    pathname === "/admin" || pathname.startsWith("/admin/");
  if (!isAdminAppPath) {
    return NextResponse.next();
  }

  const cookie = request.cookies.get(ADMIN_COOKIE);
  if (cookie?.value === ADMIN_COOKIE_VALUE) {
    return NextResponse.next();
  }

  const from = pathname + search;
  const loginUrl = new URL(routes.admin.login(), getRequestOrigin(request.url));
  loginUrl.searchParams.set("from", from);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: [
    "/",
    "/admin",
    "/admin/:path*",
    "/admin-login",
    "/shop",
    "/shop/:path*",
    "/about",
    "/accessibility",
    "/checkout/shop",
  ],
};
