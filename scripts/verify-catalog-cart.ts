/**
 * Catalog Cart: browser storage, product CTA, drawer, read-only resolve.
 * Does not write inventory, create holds, or start checkout/Cardcom.
 *
 * Run: npx tsx scripts/verify-catalog-cart.ts
 */

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { applyCatalogLaunchDiscount } from "../lib/catalogLaunchDiscount";

const root = process.cwd();
const catalogPrice = (listPrice: number) => applyCatalogLaunchDiscount(listPrice);

function read(rel: string): string {
  return readFileSync(join(root, rel), "utf8");
}

function assertCartWiring(): void {
  const cartLib = read("lib/catalogCart.ts");
  assert.match(cartLib, /up_catalog_cart/);
  assert.match(cartLib, /catalogCartTotalQuantity/);
  assert.match(
    cartLib,
    /\$\{item\.plantId\}::\$\{item\.plantSizeId\}::\$\{item\.sellableVariantId\}::\$\{item\.offerId\}/,
  );
  assert.doesNotMatch(cartLib, /potColorId/);
  assert.doesNotMatch(cartLib, /applyInventoryDelta/);
  assert.doesNotMatch(cartLib, /startCardcom/);
  assert.doesNotMatch(cartLib, /catalog_stock_holds/);

  const store = read("lib/catalogCartStore.ts");
  assert.match(store, /useSyncExternalStore/);
  assert.match(store, /localStorage/);
  assert.doesNotMatch(store, /addEventListener\(\s*["']storage["']/);
  assert.doesNotMatch(store, /sessionStorage/);

  const detailUi = read("components/shop/ShopPlantDetail.tsx");
  assert.match(detailUi, /shop\.addToCart/);
  assert.match(detailUi, /addCatalogCartItem/);
  assert.match(detailUi, /selectedVariantId/);
  assert.doesNotMatch(detailUi, /FixedBottomCTA/);
  assert.doesNotMatch(detailUi, /startCardcom/);
  assert.doesNotMatch(detailUi, /ANALYTICS_EVENTS\.removeFromCart/);

  assert.equal(existsSync(join(root, "app/cart/page.tsx")), false);

  const bar = read("components/shop/ShopCatalogBar.tsx");
  assert.match(bar, /shop\.back/);
  assert.match(bar, /rtl:rotate-180/);
  assert.doesNotMatch(bar, /catalogCartTotalQuantity/);
  assert.doesNotMatch(bar, /ShopCart/);
  assert.doesNotMatch(bar, /aria-haspopup=\"dialog\"/);
  assert.doesNotMatch(bar, /href=\"\/cart\"/);
  assert.doesNotMatch(bar, /routes\.shop\.cart/);

  const cartUi = read("components/shop/ShopCart.tsx");
  assert.match(cartUi, /role=\"dialog\"/);
  assert.match(cartUi, /shop\.cartEmpty/);
  assert.match(cartUi, /shop\.cartTotal/);
  assert.match(cartUi, /shop\.cartRemove/);
  assert.match(cartUi, /ANALYTICS_EVENTS\.removeFromCart/);
  assert.match(cartUi, /captureAnalyticsEvent/);
  assert.doesNotMatch(cartUi, /ANALYTICS_EVENTS\.addToCart/);
  assert.doesNotMatch(cartUi, /startCardcom/);
  assert.match(cartUi, /routes\.shop\.checkout\(\)/);
  assert.doesNotMatch(cartUi, /shopCheckout\(/);
  assert.doesNotMatch(cartUi, /startCatalogCardcomPayment/);
  assert.doesNotMatch(cartUi, /href=\"\/cart\"/);
  assert.doesNotMatch(cartUi, /href=\{routes\.shop\.index/);

  const resolveRoute = read("app/api/shop/cart/resolve/route.ts");
  assert.match(resolveRoute, /export async function POST/);
  assert.match(resolveRoute, /resolveCatalogCartLines/);
  assert.doesNotMatch(resolveRoute, /export async function GET/);
  assert.doesNotMatch(resolveRoute, /applyInventoryDelta/);
  assert.doesNotMatch(resolveRoute, /isAdminRequest/);
  assert.doesNotMatch(resolveRoute, /startCardcom/);

  const shopReads = read("lib/catalogShop.ts");
  assert.match(shopReads, /resolveCatalogCartLines/);
  assert.match(shopReads, /Does not write inventory/);
  assert.doesNotMatch(shopReads, /!potImage\) continue/);
  assert.doesNotMatch(shopReads, /applyInventoryDelta/);

  const header = read("components/plant/PlantPageHeader.tsx");
  assert.match(header, /shop\.cart/);
  assert.match(header, /ShopCart/);
  assert.match(header, /catalogCartTotalQuantity/);
  assert.match(header, /aria-haspopup=\"dialog\"/);
  assert.doesNotMatch(header, /routes\.shop\.cart/);

  const posLanding = read("components/plant/PosPlantLanding.tsx");
  assert.doesNotMatch(posLanding, /addCatalogCartItem/);
  assert.doesNotMatch(posLanding, /useCatalogCart/);

  const events = read("lib/analyticsEvents.ts");
  assert.match(events, /addToCart:\s*"add_to_cart"/);
  assert.match(events, /removeFromCart:\s*"remove_from_cart"/);
  assert.match(events, /productView:\s*"product_view"/);

  const tracker = read("components/analytics/TrackProductView.tsx");
  assert.match(tracker, /captureOncePerSession/);
  assert.match(tracker, /ANALYTICS_EVENTS\.productView/);

  const routes = read("lib/routes.ts");
  assert.doesNotMatch(routes, /cart: \(\) => "\/cart"/);
  assert.match(routes, /shopCartResolve: \(\) => "\/api\/shop\/cart\/resolve"/);

  console.log("verify-catalog-cart: drawer links to checkout without starting payment");
}

async function assertCartHelpers(): Promise<void> {
  const cart = await import("../lib/catalogCart");
  assert.deepEqual(cart.parseCatalogCart(null), cart.EMPTY_CATALOG_CART);
  assert.deepEqual(cart.parseCatalogCart("not-json"), cart.EMPTY_CATALOG_CART);
  assert.deepEqual(cart.parseCatalogCart('{"v":2,"items":[]}'), cart.EMPTY_CATALOG_CART);
  assert.deepEqual(
    cart.parseCatalogCart(
      '{"v":1,"items":[{"plantId":"p","plantVariantId":"v","potVariantId":null,"quantity":1.5}]}',
    ),
    cart.EMPTY_CATALOG_CART,
  );

  const legacy = cart.parseCatalogCart(
    JSON.stringify({
      v: 1,
      items: [
        { plantId: "p1", plantVariantId: "v1", potVariantId: null, quantity: 2 },
        { plantId: "p1", plantVariantId: "v1", potVariantId: null, quantity: 1 },
      ],
    }),
  );
  assert.deepEqual(legacy, cart.EMPTY_CATALOG_CART);
  assert.equal(
    cart.parseCatalogCartRequest({
      v: 1,
      items: [{ plantId: "p1", plantVariantId: "v1", potVariantId: null, quantity: 1 }],
    }),
    null,
  );

  const noPot = {
    plantId: "p1",
    plantSizeId: "size-1",
    sellableVariantId: "sv-1",
    offerId: "offer-1",
  };
  const withPot = { ...noPot, sellableVariantId: "sv-pot", offerId: "offer-pot" };
  const otherSize = { ...noPot, plantSizeId: "size-2", sellableVariantId: "sv-2" };
  assert.notEqual(cart.catalogCartItemKey(withPot), cart.catalogCartItemKey(noPot));
  assert.notEqual(cart.catalogCartItemKey(noPot), cart.catalogCartItemKey(otherSize));

  const merged = cart.parseCatalogCart(
    JSON.stringify({
      v: 2,
      items: [
        { ...noPot, quantity: 2 },
        { ...noPot, quantity: 1 },
      ],
    }),
  );
  assert.equal(merged.v, 2);
  assert.equal(merged.items.length, 1);
  assert.equal(merged.items[0]?.quantity, 3);

  let next = cart.addCatalogCartItem(cart.EMPTY_CATALOG_CART, noPot, 2);
  assert.equal(next.added, true);
  assert.equal(next.cart.items[0]?.quantity, 1);
  next = cart.addCatalogCartItem(next.cart, noPot, 2);
  assert.equal(next.added, true);
  assert.equal(next.cart.items[0]?.quantity, 2);
  next = cart.addCatalogCartItem(next.cart, noPot, 2);
  assert.equal(next.added, false);
  assert.equal(next.cart.items[0]?.quantity, 2);

  const mixed = cart.addCatalogCartItem(next.cart, withPot, 2);
  assert.equal(mixed.added, true);
  assert.equal(mixed.cart.items.length, 2);
  assert.equal(cart.catalogCartTotalQuantity(mixed.cart), 3);

  const bumped = cart.updateCatalogCartQuantity(mixed.cart, noPot, 1, 2);
  assert.equal(bumped.v, 2);
  if (bumped.v !== 2) throw new Error("expected v2");
  assert.equal(bumped.items.find((item) => item.sellableVariantId === "sv-1")?.quantity, 1);
  const blocked = cart.updateCatalogCartQuantity(bumped, noPot, 9, 2);
  assert.equal(blocked.v, 2);
  if (blocked.v !== 2) throw new Error("expected v2");
  assert.equal(blocked.items.find((item) => item.sellableVariantId === "sv-1")?.quantity, 2);
  const removed = cart.removeCatalogCartItem(blocked, withPot);
  assert.equal(removed.v, 2);
  if (removed.v !== 2) throw new Error("expected v2");
  assert.equal(removed.items.length, 1);
  assert.equal(removed.items[0]?.sellableVariantId, "sv-1");

  const request = cart.parseCatalogCartRequest({
    v: 2,
    items: [{ ...noPot, quantity: 1 }],
  });
  assert.equal(request?.v, 2);
  assert.equal(request && request.v === 2 ? request.items.length : 0, 1);
  assert.equal(cart.parseCatalogCartRequest({ items: "nope" }), null);

  console.log("verify-catalog-cart: helpers ok");
}

async function main(): Promise<void> {
  assertCartWiring();
  await assertCartHelpers();

  await import("./stub-server-only.mjs");
  const { loadEnvLocal } = await import("./load-env-local.mjs");
  await loadEnvLocal();

  const { sql } = await import("../lib/db");
  const { createPlant, deletePlant, getPlantByIdAsync, updatePlant } = await import(
    "../lib/plantStorage"
  );
  const { createPlantVariant } = await import("../lib/plantVariantStorage");
  const { applyInventoryDelta, getInventoryQuantity } = await import("../lib/inventoryStorage");
  const { readCatalogShopDetail, resolveCatalogCartLines } = await import("../lib/catalogShop");
  const { createPot, updatePot } = await import("../lib/potStorage");
  const { applyPotInventoryDelta } = await import("../lib/potInventoryStorage");
  const { createSellableVariant } = await import("../lib/sellableVariantStorage");
  const { createOrReusePlantOffer } = await import("../lib/offerStorage");

  const plantRows = await sql`SELECT id, inventory_type FROM plants`;
  const plantRow = (plantRows as { id: string; inventory_type: string | null }[]).find(
    (row) => (row.inventory_type ?? "plants") === "plants",
  );
  assert.ok(plantRow, "need a plant catalog row");
  const sourcePlant = await getPlantByIdAsync(plantRow.id);
  assert.ok(sourcePlant);

  const tag = `catalog-cart-verify-${randomUUID().slice(0, 8)}`;
  const testPlantId = randomUUID();
  const variantIds: string[] = [];
  const sellableIds: string[] = [];
  const potIds: string[] = [];
  const attemptIds: string[] = [];

  async function seedOffer(plantSizeId: string, price: number, potId: string | null) {
    const variant = await createSellableVariant({
      plantId: testPlantId,
      plantSizeId,
      potId,
    });
    sellableIds.push(variant.sellableVariantId);
    const created = await createOrReusePlantOffer({
      sellableVariantId: variant.sellableVariantId,
      consumerPrice: price,
      availabilities: [{ scope: "catalog" }],
    });
    return { sellableVariantId: variant.sellableVariantId, offerId: created.offer.id };
  }

  const {
    assertNoDevFixtureResidue,
    cleanupDevFixturesOrThrow,
    removeDevFixtureResidue,
  } = await import("./dev-fixture-residue.ts");

  async function cleanup(): Promise<void> {
    await cleanupDevFixturesOrThrow("verify-catalog-cart", async () => {
      if (attemptIds.length > 0) {
        await sql`DELETE FROM catalog_stock_holds WHERE attempt_id = ANY(${attemptIds}::uuid[])`;
        await sql`DELETE FROM payment_attempts WHERE id = ANY(${attemptIds}::uuid[])`;
      }
      if (sellableIds.length > 0) {
        await sql`
          DELETE FROM offer_availabilities
          WHERE offer_id IN (
            SELECT id FROM offers WHERE sellable_variant_id = ANY(${sellableIds}::uuid[])
          )
        `;
        await sql`DELETE FROM offers WHERE sellable_variant_id = ANY(${sellableIds}::uuid[])`;
        await sql`DELETE FROM sellable_variants WHERE id = ANY(${sellableIds}::uuid[])`;
      }
      if (variantIds.length > 0) {
        await sql`DELETE FROM inventory_history WHERE variant_id = ANY(${variantIds}::uuid[])`;
        await sql`DELETE FROM inventory WHERE variant_id = ANY(${variantIds}::uuid[])`;
        await sql`DELETE FROM plant_variants WHERE id = ANY(${variantIds}::uuid[])`;
      }
      await deletePlant(testPlantId);
      if (potIds.length > 0) {
        await sql`DELETE FROM pots WHERE id = ANY(${potIds}::uuid[])`;
      }
      await removeDevFixtureResidue(sql, {
        plantPrefixes: [tag],
        potPrefixes: [tag],
      });
      await assertNoDevFixtureResidue(sql);
    });
  }

  try {
    const createdPlant = await createPlant({
      ...sourcePlant,
      id: testPlantId,
      name: tag,
      nameHe: "צמח עגלה",
      catalogPublished: false,
      createdAt: new Date().toISOString(),
    });

    const small = await createPlantVariant({
      plantId: testPlantId,
      sizeLabel: "S",
      nurseryPotDiameterCm: 12,
    });
    const medium = await createPlantVariant({
      plantId: testPlantId,
      sizeLabel: "M",
      nurseryPotDiameterCm: 17,
    });
    const unpriced = await createPlantVariant({
      plantId: testPlantId,
      sizeLabel: "L",
      nurseryPotDiameterCm: 8,
    });
    variantIds.push(small.id, medium.id, unpriced.id);
    await applyInventoryDelta({ variantId: medium.id, delta: 2, note: `${tag} receive` });

    const clay = await createPot({
      name: `${tag} clay`,
      nameHe: "חימר",
      image: "/plant-library/catalog-cart-pot.jpg",
    });
    potIds.push(clay.id);
    await sql`UPDATE pots SET color = 'Black' WHERE id = ${clay.id}::uuid`;
    await applyPotInventoryDelta({
      potId: clay.id,
      delta: 2,
      note: `${tag} pot`,
    });
    const mediumOffer = await seedOffer(medium.id, 90, null);
    const smallOffer = await seedOffer(small.id, 40, null);
    const potOffer = await seedOffer(medium.id, 125, clay.id);

    const line = (
      offer: { sellableVariantId: string; offerId: string },
      patch: { quantity?: number; plantSizeId?: string } = {},
    ) => ({
      plantId: testPlantId,
      plantSizeId: patch.plantSizeId ?? medium.id,
      sellableVariantId: offer.sellableVariantId,
      offerId: offer.offerId,
      quantity: patch.quantity ?? 1,
    });

    const unpublished = await resolveCatalogCartLines([line(mediumOffer)]);
    assert.equal(unpublished.length, 0);

    await updatePlant(testPlantId, { ...createdPlant, catalogPublished: true });

    const historyBefore = await sql`
      SELECT count(*)::int AS n FROM inventory_history WHERE variant_id = ${medium.id}::uuid
    `;
    const qtyBefore = await getInventoryQuantity(medium.id);

    const clamped = await resolveCatalogCartLines([line(mediumOffer, { quantity: 5 })]);
    assert.equal(clamped.length, 1);
    assert.equal(clamped[0]?.quantity, 2);
    assert.equal(clamped[0]?.availableQuantity, 2);
    assert.equal(clamped[0]?.unitPrice, catalogPrice(90));

    const holdAttemptId = randomUUID();
    attemptIds.push(holdAttemptId);
    await sql`
      INSERT INTO payment_attempts (
        id, status, pos_spot_id, channel, product_id, product_name,
        full_name, customer_email, phone, fulfillment_method, amount,
        payment_resume_token, created_at, updated_at, expires_at
      ) VALUES (
        ${holdAttemptId}::uuid,
        'awaiting_payment',
        NULL,
        'catalog',
        ${testPlantId},
        ${tag},
        'Hold Test',
        '',
        '0500000000',
        'delivery',
        90,
        ${`cart-hold-${holdAttemptId}`},
        now(),
        now(),
        now() + interval '17 minutes'
      )
    `;
    await sql`
      INSERT INTO catalog_stock_holds (
        attempt_id, plant_variant_id, pot_id, quantity, status, expires_at
      ) VALUES (
        ${holdAttemptId}::uuid,
        ${medium.id}::uuid,
        NULL,
        1,
        'active',
        now() + interval '17 minutes'
      )
    `;
    const held = await resolveCatalogCartLines([line(mediumOffer, { quantity: 5 })]);
    assert.equal(held.length, 1);
    assert.equal(held[0]?.quantity, 1);
    assert.equal(held[0]?.availableQuantity, 1);
    assert.equal(await getInventoryQuantity(medium.id), qtyBefore);

    await sql`
      UPDATE catalog_stock_holds
      SET expires_at = now() - interval '1 minute', updated_at = now()
      WHERE attempt_id = ${holdAttemptId}::uuid
    `;
    const expiredHold = await resolveCatalogCartLines([line(mediumOffer, { quantity: 5 })]);
    assert.equal(expiredHold[0]?.availableQuantity, 2);
    await sql`DELETE FROM catalog_stock_holds WHERE attempt_id = ${holdAttemptId}::uuid`;
    await sql`DELETE FROM payment_attempts WHERE id = ${holdAttemptId}::uuid`;
    attemptIds.pop();
    assert.equal(clamped[0]?.potId, null);
    assert.equal(clamped[0]?.name, tag);

    const oos = await resolveCatalogCartLines([
      line(smallOffer, { plantSizeId: small.id, quantity: 1 }),
    ]);
    assert.equal(oos.length, 0);

    const missingPrice = await resolveCatalogCartLines([
      {
        plantId: testPlantId,
        plantSizeId: unpriced.id,
        sellableVariantId: randomUUID(),
        offerId: "missing-offer",
        quantity: 1,
      },
    ]);
    assert.equal(missingPrice.length, 0);

    const withPotLines = await resolveCatalogCartLines([line(potOffer)]);
    assert.equal(withPotLines.length, 1);
    assert.equal(withPotLines[0]?.potId, clay.id);
    assert.equal(withPotLines[0]?.unitPrice, catalogPrice(125));
    assert.equal(withPotLines[0]?.potColor, "Black");
    const pictured = (await readCatalogShopDetail(testPlantId))?.sizes
      .find((entry) => entry.id === medium.id)
      ?.variants.find((entry) => entry.id === potOffer.sellableVariantId);
    assert.equal(pictured?.potImage, "/plant-library/catalog-cart-pot.jpg");
    await updatePot({ potId: clay.id, image: null });
    const withoutImage = await resolveCatalogCartLines([line(potOffer)]);
    assert.equal(withoutImage.length, 1);
    assert.equal(withoutImage[0]?.potId, clay.id);
    assert.equal(withoutImage[0]?.unitPrice, catalogPrice(125));
    assert.equal(withoutImage[0]?.offerId, potOffer.offerId);
    const cleared = (await readCatalogShopDetail(testPlantId))?.sizes
      .find((entry) => entry.id === medium.id)
      ?.variants.find((entry) => entry.id === potOffer.sellableVariantId);
    assert.ok(cleared);
    assert.equal(cleared.potImage, undefined);
    assert.equal(cleared.offerId, potOffer.offerId);

    const mixedLines = await resolveCatalogCartLines([
      line(mediumOffer),
      line(potOffer),
      line(smallOffer, { plantSizeId: small.id }),
    ]);
    assert.equal(mixedLines.length, 2);
    assert.equal(mixedLines[0]?.potId, null);
    assert.equal(mixedLines[1]?.potId, clay.id);

    const historyAfter = await sql`
      SELECT count(*)::int AS n FROM inventory_history WHERE variant_id = ${medium.id}::uuid
    `;
    assert.equal(
      Number((historyAfter as { n: string | number }[])[0]?.n),
      Number((historyBefore as { n: string | number }[])[0]?.n),
    );
    assert.equal(await getInventoryQuantity(medium.id), qtyBefore);

    const current = await getPlantByIdAsync(testPlantId);
    assert.ok(current);
    await updatePlant(testPlantId, { ...current, catalogPublished: false });
    const afterUnpublish = await resolveCatalogCartLines([line(mediumOffer)]);
    assert.equal(afterUnpublish.length, 0);
  } finally {
    await cleanup();
  }

  console.log("verify-catalog-cart: ok");
}

main().catch((error) => {
  console.error("verify-catalog-cart FAILED", error);
  process.exit(1);
});
