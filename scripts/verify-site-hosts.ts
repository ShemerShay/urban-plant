/**
 * Dual-domain host helpers + middleware wiring (shop vs operational).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  getPublicAppOrigin,
  getPublicShopOrigin,
  publicCatalogShopUrl,
} from "../lib/routes";
import {
  DEFAULT_SHOP_ORIGIN,
  isLocalDevHost,
  isOperationalHostname,
  isPublicShopPath,
  isShopHostname,
  OPERATIONAL_HOST,
  requestHostname,
  SHOP_HOST,
  SHOP_HOST_WWW,
} from "../lib/siteHosts";

assert.equal(isShopHostname(SHOP_HOST), true);
assert.equal(isShopHostname(SHOP_HOST_WWW), true);
assert.equal(isShopHostname(OPERATIONAL_HOST), false);
assert.equal(isOperationalHostname(OPERATIONAL_HOST), true);
assert.equal(isOperationalHostname(SHOP_HOST), false);
assert.equal(isLocalDevHost("localhost"), true);
assert.equal(isLocalDevHost(SHOP_HOST), false);

assert.equal(isPublicShopPath("/shop"), true);
assert.equal(isPublicShopPath("/shop/plants/x"), true);
assert.equal(isPublicShopPath("/about"), true);
assert.equal(isPublicShopPath("/accessibility"), true);
assert.equal(isPublicShopPath("/checkout/shop"), true);
assert.equal(isPublicShopPath("/pos/demo"), false);
assert.equal(isPublicShopPath("/checkout/pos/demo"), false);
assert.equal(isPublicShopPath("/payment/success"), false);
assert.equal(isPublicShopPath("/api/payments/cardcom/webhook"), false);
assert.equal(isPublicShopPath("/admin"), false);

assert.equal(
  requestHostname({
    headers: { get: (n) => (n === "x-forwarded-host" ? "cleaf.co.il, localhost" : null) },
    nextUrl: { host: "urban-plant-beherha.netlify.app" },
  }),
  "cleaf.co.il",
);

delete process.env.SHOP_ORIGIN;
assert.equal(getPublicShopOrigin(), DEFAULT_SHOP_ORIGIN);
assert.equal(publicCatalogShopUrl(), "https://cleaf.co.il/");

process.env.SHOP_ORIGIN = "https://cleaf.co.il";
assert.equal(getPublicShopOrigin(), "https://cleaf.co.il");

process.env.APP_ORIGIN = "https://urban-plant-beherha.netlify.app";
assert.equal(getPublicAppOrigin(), "https://urban-plant-beherha.netlify.app");

const middleware = readFileSync("middleware.ts", "utf8");
assert.match(middleware, /isShopHostname/);
assert.match(middleware, /isOperationalHostname/);
assert.match(middleware, /NextResponse\.rewrite/);
assert.match(middleware, /routes\.shop\.index\(\)/);
assert.match(middleware, /isAdminPath/);
assert.match(middleware, /isPublicShopPath/);
assert.match(middleware, /ADMIN_COOKIE/);
assert.match(middleware, /matcher:\s*\[[\s\S]*"\/shop"/);
assert.doesNotMatch(middleware, /\/pos\//);

const prep = readFileSync("lib/catalogPaymentPrep.ts", "utf8");
assert.match(prep, /getPublicShopOrigin/);
assert.match(prep, /getPublicAppOrigin/);
assert.match(prep, /failedRedirectUrl: absoluteAppUrl\(browserOrigin/);
assert.match(prep, /webHookUrl: absoluteAppUrl\(webhookOrigin/);

const home = readFileSync("app/page.tsx", "utf8");
assert.match(home, /redirect\(routes\.admin\.index\(\)\)/);

console.log("verify-site-hosts: ok");
