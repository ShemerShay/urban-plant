/**
 * Unit checks for the Cleaf Store launch discount helper.
 * Run: npx tsx scripts/verify-catalog-launch-discount.ts
 */

import assert from "node:assert/strict";

import {
  CATALOG_LAUNCH_DISCOUNT_PERCENT,
  applyCatalogLaunchDiscount,
  catalogLaunchDiscountPercent,
  catalogLaunchUnitPrice,
  isCatalogLaunchDiscountActive,
  roundCatalogMoney,
} from "../lib/catalogLaunchDiscount";

assert.equal(CATALOG_LAUNCH_DISCOUNT_PERCENT, 10);
assert.equal(isCatalogLaunchDiscountActive(), true);
assert.equal(catalogLaunchDiscountPercent(), 10);

assert.equal(applyCatalogLaunchDiscount(120), 108);
assert.equal(applyCatalogLaunchDiscount(40), 36);
assert.equal(applyCatalogLaunchDiscount(55), 49.5);
assert.equal(applyCatalogLaunchDiscount(125), 112.5);
assert.equal(applyCatalogLaunchDiscount(10.05), 9.05);
assert.equal(applyCatalogLaunchDiscount(119.99), 107.99);

assert.equal(roundCatalogMoney(108.005), 108.01);
assert.deepEqual(catalogLaunchUnitPrice(120), {
  listPrice: 120,
  unitPrice: 108,
  discountPercent: 10,
});

console.log("verify-catalog-launch-discount: ok");
