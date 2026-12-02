/**
 * Static verification that product analytics events are wired at the intended points.
 * Does not send events to PostHog.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { cleanAnalyticsProps } from "../lib/analyticsEvents.ts";
import {
  browserIsInternal,
  posScanInternalProps,
  syncInternalBrowser,
} from "../lib/internalTraffic.ts";

const root = process.cwd();

function read(rel: string): string {
  return readFileSync(join(root, rel), "utf8");
}

const helpers = read("lib/analyticsEvents.ts");
assert.match(helpers, /pos_scan/);
assert.match(helpers, /checkout_started/);
assert.match(helpers, /payment_started/);
assert.match(helpers, /purchase_completed/);
assert.match(helpers, /product_view/);
assert.match(helpers, /add_to_cart/);
assert.match(helpers, /remove_from_cart/);
assert.match(helpers, /inventory_type/);
assert.match(helpers, /captureOncePerSession/);
assert.match(helpers, /captureAnalyticsEvent/);
assert.match(helpers, /shouldCaptureBusinessAnalytics/);
assert.match(helpers, /NODE_ENV === ["']production["']/);

const nextConfig = read("next.config.ts");
assert.match(nextConfig, /source:\s*"\/pos\/:spotSlug"/);
assert.match(nextConfig, /destination:\s*"\/checkout\/pos\/:spotSlug"/);
assert.match(nextConfig, /permanent:\s*false/);

const checkoutPage = read("app/checkout/pos/[spotSlug]/page.tsx");
assert.match(checkoutPage, /TrackPosScan/);
assert.match(checkoutPage, /TrackCheckoutStarted/);
assert.match(checkoutPage, /analyticsContext/);
assert.match(checkoutPage, /inventory_type/);
assert.match(checkoutPage, /FlowerPosScanRedirect/);
const flowerHandoff = checkoutPage.slice(
  checkoutPage.indexOf("if (isFlowerCheckout)"),
  checkoutPage.indexOf("const orderId"),
);
assert.match(flowerHandoff, /FlowerPosScanRedirect/);
assert.doesNotMatch(flowerHandoff, /TrackPosScan/);
assert.doesNotMatch(flowerHandoff, /RedirectToExternalUrl/);
assert.doesNotMatch(flowerHandoff, /TrackCheckoutStarted/);

const flowerRedirect = read("components/checkout/FlowerPosScanRedirect.tsx");
assert.match(flowerRedirect, /captureOncePerSession/);
assert.match(flowerRedirect, /ANALYTICS_EVENTS\.posScan/);
assert.match(flowerRedirect, /window\.location\.assign/);
assert.match(flowerRedirect, /MAX_WAIT_MS = 400/);
assert.match(flowerRedirect, /window\.location\.assign\(url\)/);
assert.ok(
  flowerRedirect.indexOf("captureOncePerSession") <
    flowerRedirect.indexOf("window.location.assign(url)"),
  "pos_scan must be attempted before Cardcom navigation",
);

const checkoutForm = read("components/checkout/CheckoutForm.tsx");
assert.match(checkoutForm, /ANALYTICS_EVENTS\.paymentStarted/);
assert.match(checkoutForm, /currency: "ILS"/);
assert.match(checkoutForm, /isInternal: browserIsInternal\(\)/);
assert.match(checkoutForm, /window\.location\.assign/);
assert.doesNotMatch(checkoutForm, /captureOncePerSession/);
assert.ok(
  checkoutForm.indexOf("captureAnalyticsEvent") <
    checkoutForm.indexOf("window.location.assign(data.paymentUrl)"),
  "payment_started must fire before Cardcom redirect",
);

const successPage = read("app/success/page.tsx");
assert.match(successPage, /TrackPurchaseCompleted/);
assert.match(successPage, /isVerifiedPaidOrderStatus/);
assert.match(successPage, /trackVerifiedPurchase/);
assert.match(successPage, /channel === "catalog"/);
assert.match(successPage, /currency="ILS"/);

const shopCheckout = read("components/shop/ShopCheckout.tsx");
assert.match(shopCheckout, /ANALYTICS_EVENTS\.checkoutStarted/);
assert.match(shopCheckout, /ANALYTICS_EVENTS\.paymentStarted/);
assert.match(shopCheckout, /channel: "catalog"/);
assert.match(shopCheckout, /currency: "ILS"/);
assert.match(shopCheckout, /captureOncePerSession/);
assert.ok(
  shopCheckout.indexOf("captureAnalyticsEvent") <
    shopCheckout.indexOf("window.location.assign(data.paymentUrl)"),
  "catalog payment_started must be attempted before redirect",
);
assert.match(shopCheckout, /isInternal: browserIsInternal\(\)/);

const flowerHandoffEvents = read("components/checkout/FlowerPosScanRedirect.tsx");
assert.doesNotMatch(flowerHandoffEvents, /checkoutStarted/);
assert.doesNotMatch(flowerHandoffEvents, /paymentStarted/);

const purchaseTrack = read("components/analytics/TrackPurchaseCompleted.tsx");
assert.match(purchaseTrack, /order_id/);
assert.match(purchaseTrack, /purchaseCompleted/);
assert.match(purchaseTrack, /inventory_type/);

const provider = read("components/PostHogProvider.tsx");
const internalTraffic = read("lib/internalTraffic.ts");
const trackPosScan = read("components/analytics/TrackPosScan.tsx");
assert.match(internalTraffic, /up_internal/);
assert.match(internalTraffic, /up_ph_internal/);
assert.match(internalTraffic, /syncInternalBrowser/);
assert.match(internalTraffic, /posScanInternalProps/);
assert.match(provider, /syncInternalBrowser/);
assert.match(provider, /useSearchParams/);
assert.match(provider, /usePathname/);
assert.match(provider, /is_internal:\s*true/);
assert.match(provider, /posthog\.register/);
// Recorder-only side-effect import; keep default posthog-js for React compatibility.
assert.match(provider, /import\s+['"]posthog-js\/dist\/posthog-recorder['"]/);
assert.match(provider, /import\s+posthog\s+from\s+['"]posthog-js['"]/);
assert.match(provider, /from\s+['"]posthog-js\/react['"]/);
assert.doesNotMatch(provider, /module\.full\.no-external/);
assert.doesNotMatch(provider, /module\.no-external/);
assert.doesNotMatch(provider, /disable_session_recording/);
assert.doesNotMatch(provider, /pagehide/);
assert.doesNotMatch(provider, /session_recording\s*:/);
assert.match(trackPosScan, /posScanInternalProps\(\)/);
assert.match(flowerRedirect, /posScanInternalProps\(\)/);
assert.match(helpers, /is_internal\?: true/);

type MockBrowser = {
  url: URL;
  storage: Map<string, string>;
  cookie: string;
  storageThrows: boolean;
};

function installBrowser(initialHref: string): MockBrowser {
  const state: MockBrowser = {
    url: new URL(initialHref),
    storage: new Map(),
    cookie: "",
    storageThrows: false,
  };
  const win = {
    location: {
      get href() {
        return state.url.href;
      },
      get pathname() {
        return state.url.pathname;
      },
      get search() {
        return state.url.search;
      },
      get hash() {
        return state.url.hash;
      },
    },
    localStorage: {
      getItem(key: string) {
        if (state.storageThrows) throw new Error("storage blocked");
        return state.storage.has(key) ? state.storage.get(key)! : null;
      },
      setItem(key: string, value: string) {
        if (state.storageThrows) throw new Error("storage blocked");
        state.storage.set(key, value);
      },
    },
    history: {
      replaceState(_data: unknown, _title: string, next: string) {
        state.url = new URL(next, state.url.origin);
      },
    },
  };
  Object.assign(globalThis, {
    window: win,
    document: {
      get cookie() {
        return state.cookie;
      },
      set cookie(value: string) {
        state.cookie = value.split(";")[0]?.trim() ?? "";
      },
    },
  });
  return state;
}

const external = installBrowser("https://urban-plant.test/shop");
assert.equal(syncInternalBrowser(), false);
assert.equal(browserIsInternal(), false);
assert.deepEqual(posScanInternalProps(), {});
assert.equal(external.storage.size, 0);
assert.equal(external.cookie, "");

const firstLoad = installBrowser("https://urban-plant.test/shop?up_internal=1&ref=qr");
assert.equal(syncInternalBrowser(), true);
assert.equal(firstLoad.url.pathname + firstLoad.url.search, "/shop?ref=qr");
assert.equal(firstLoad.storage.get("up_ph_internal"), "1");
assert.equal(firstLoad.cookie, "up_internal=1");
assert.deepEqual(posScanInternalProps(), { is_internal: true });

const reloaded = installBrowser("https://urban-plant.test/checkout/pos/spot");
reloaded.storage.set("up_ph_internal", "1");
assert.equal(syncInternalBrowser(), true);
assert.equal(reloaded.cookie, "up_internal=1");
assert.equal(reloaded.url.pathname, "/checkout/pos/spot");

const navigated = installBrowser("https://urban-plant.test/shop");
assert.equal(
  syncInternalBrowser({ pathname: "/checkout/pos/spot", search: "up_internal=1" }),
  true,
);
assert.equal(navigated.url.pathname + navigated.url.search, "/checkout/pos/spot");
assert.equal(navigated.storage.get("up_ph_internal"), "1");
assert.equal(browserIsInternal(), true);
assert.equal(
  syncInternalBrowser({ pathname: "/shop", search: "" }),
  true,
);
assert.equal(navigated.storage.get("up_ph_internal"), "1");

const cookieOnly = installBrowser("https://urban-plant.test/shop");
cookieOnly.cookie = "up_internal=1";
assert.equal(browserIsInternal(), true);
assert.equal(syncInternalBrowser(), true);
assert.equal(cookieOnly.storage.get("up_ph_internal"), "1");
assert.deepEqual(posScanInternalProps(), { is_internal: true });

const storageBlocked = installBrowser("https://urban-plant.test/pos/spot?up_internal=1");
storageBlocked.storageThrows = true;
assert.equal(syncInternalBrowser(), true);
assert.equal(storageBlocked.cookie, "up_internal=1");
assert.equal(storageBlocked.url.search, "");
assert.deepEqual(posScanInternalProps(), { is_internal: true });

const customer = installBrowser("https://urban-plant.test/shop/plants/1");
assert.deepEqual(cleanAnalyticsProps({ plant_id: "plant-1", ...posScanInternalProps() }), {
  plant_id: "plant-1",
});
customer.storage.set("up_ph_internal", "1");
assert.deepEqual(cleanAnalyticsProps({ plant_id: "plant-1", ...posScanInternalProps() }), {
  plant_id: "plant-1",
  is_internal: true,
});

const productView = read("components/analytics/TrackProductView.tsx");
assert.match(productView, /captureOncePerSession/);
assert.match(productView, /ANALYTICS_EVENTS\.productView/);
assert.doesNotMatch(productView, /add_to_cart/);
assert.doesNotMatch(productView, /remove_from_cart/);

const plantDetail = read("components/shop/ShopPlantDetail.tsx");
assert.match(plantDetail, /ANALYTICS_EVENTS\.addToCart/);
assert.match(plantDetail, /captureAnalyticsEvent/);
assert.doesNotMatch(plantDetail, /captureOncePerSession/);
assert.doesNotMatch(plantDetail, /ANALYTICS_EVENTS\.removeFromCart/);

const shopCart = read("components/shop/ShopCart.tsx");
assert.match(shopCart, /ANALYTICS_EVENTS\.removeFromCart/);
assert.match(shopCart, /captureAnalyticsEvent/);
assert.doesNotMatch(shopCart, /ANALYTICS_EVENTS\.addToCart/);
assert.doesNotMatch(shopCart, /captureOncePerSession/);

console.log("OK: analytics event wiring verified");
