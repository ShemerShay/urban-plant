/**
 * Locale foundation checks (cookie + html attrs + switcher wiring).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE,
  localeDisplayFontClass,
  localeHtmlDir,
  localeHtmlLang,
  parseLocale,
} from "../lib/locale";
import { formatStoredDeliveryAddressDisplay } from "../lib/deliveryAddress";
import { formatPrice } from "../lib/mockPlants";

assert.equal(DEFAULT_LOCALE, "he");
assert.equal(parseLocale(undefined), "he");
assert.equal(parseLocale("nope"), "he");
assert.equal(parseLocale("he"), "he");
assert.equal(parseLocale("en"), "en");
assert.equal(localeHtmlLang("en"), "en");
assert.equal(localeHtmlDir("en"), "ltr");
assert.equal(localeHtmlLang("he"), "he");
assert.equal(localeHtmlDir("he"), "rtl");
assert.equal(LOCALE_COOKIE, "up_locale");
assert.equal(localeDisplayFontClass("he"), "font-sans");
assert.equal(localeDisplayFontClass("en"), "font-display");
assert.equal(formatPrice(120, "ILS"), formatPrice(120, "ILS", "en"));
assert.equal(
  formatStoredDeliveryAddressDisplay("Tel Aviv, Rothschild Blvd 12"),
  formatStoredDeliveryAddressDisplay("Tel Aviv, Rothschild Blvd 12", "en"),
);

const root = process.cwd();
function read(rel: string): string {
  return readFileSync(join(root, rel), "utf8");
}

const layout = read("app/layout.tsx");
assert.match(layout, /lang=\{localeHtmlLang\(locale\)\}/);
assert.match(layout, /dir=\{localeHtmlDir\(locale\)\}/);
assert.match(layout, /LocaleProvider/);
assert.match(layout, /locale === "he"/);
assert.match(layout, /חוויית מסחר בצמחים מבוססת QR/);
assert.match(layout, /Noto_Sans_Hebrew/);
assert.match(layout, /notoSansHebrew\.variable/);

const globals = read("app/globals.css");
assert.match(globals, /font-family:\s*var\(--font-sans\)/);
assert.match(globals, /html\[lang="he"\][\s\S]*--font-sans:\s*var\(--font-noto-sans-hebrew\)/);
assert.match(globals, /--font-display:\s*var\(--font-cormorant\)/);
assert.match(globals, /\.font-serif-display[\s\S]*var\(--font-display\)/);

const header = read("components/plant/PlantPageHeader.tsx");
assert.match(header, /dir="ltr"/);
assert.match(header, /flex-row-reverse/);
assert.match(header, /items-center/);
assert.match(header, /sticky top-0/);
assert.match(header, /\/brand\/cleaf-logo\.png/);
assert.match(header, /alt="Cleaf"/);
assert.match(header, /href=\{routes\.shop\.index\(\)\}/);
const switcherIdx = header.indexOf("<LanguageSwitcher");
const locationIdx = header.indexOf("{knownPartner ?");
assert.ok(switcherIdx > 0 && locationIdx > switcherIdx);

const nextConfig = read("next.config.ts");
assert.match(nextConfig, /source:\s*"\/pos\/:spotSlug"/);
assert.match(nextConfig, /destination:\s*"\/checkout\/pos\/:spotSlug"/);

const checkout = read("app/checkout/pos/[spotSlug]/page.tsx");
assert.match(checkout, /<PlantPageHeader knownPartner=/);

const displayLabels = read("lib/displayLabels.ts");
assert.match(displayLabels, /checkout\.fulfillment\.pickup/);
assert.doesNotMatch(displayLabels, /checkout\.fulfillment\.take/);

const login = read("app/admin-login/AdminLoginForm.tsx");
assert.match(login, /LanguageSwitcher/);
assert.match(login, /localeDisplayFontClass/);

const adminLayout = read("app/admin/layout.tsx");
assert.match(adminLayout, /AdminShell/);
const adminShell = read("components/admin/AdminShell.tsx");
assert.match(adminShell, /LanguageSwitcher/);

const api = read("app/api/locale/route.ts");
assert.match(api, /LOCALE_COOKIE/);
assert.doesNotMatch(api, /feature\/hebrew-ui/);

console.log("OK: locale foundation wiring verified");
