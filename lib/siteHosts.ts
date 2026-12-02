/**
 * Production hostnames for the dual-domain Netlify site.
 * Shop (cleaf.co.il) is public catalog; operational (netlify.app) is admin + POS.
 */

export const OPERATIONAL_HOST = "urban-plant-beherha.netlify.app";
export const SHOP_HOST = "cleaf.co.il";
export const SHOP_HOST_WWW = "www.cleaf.co.il";

export const DEFAULT_SHOP_ORIGIN = `https://${SHOP_HOST}`;
export const DEFAULT_OPERATIONAL_ORIGIN = `https://${OPERATIONAL_HOST}`;

/** Host from the public request (prefers x-forwarded-host). */
export function requestHostname(request: {
  headers: { get: (name: string) => string | null };
  nextUrl: { host: string };
}): string {
  const forwarded = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const raw = (forwarded || request.nextUrl.host).trim().toLowerCase();
  return raw.replace(/:\d+$/, "");
}

export function isLocalDevHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  return (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host.endsWith(".local")
  );
}

export function isShopHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  return host === SHOP_HOST || host === SHOP_HOST_WWW;
}

export function isOperationalHostname(hostname: string): boolean {
  return hostname.trim().toLowerCase() === OPERATIONAL_HOST;
}

/** Public catalog paths that should live on the shop origin (not POS/payment/API). */
export function isPublicShopPath(pathname: string): boolean {
  const path = (pathname.split("?")[0] ?? "").trim();
  if (path === "/shop" || path.startsWith("/shop/")) return true;
  if (path === "/about" || path === "/accessibility") return true;
  if (path === "/checkout/shop") return true;
  return false;
}
