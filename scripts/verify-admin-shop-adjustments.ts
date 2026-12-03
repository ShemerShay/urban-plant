/**
 * Release checks for legacy Offer availability, plant removal, and partner deletion.
 * Isolated development fixtures. Refuses the production database.
 * Run: npx tsx scripts/verify-admin-shop-adjustments.ts
 */

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { ADMIN_COOKIE, ADMIN_COOKIE_VALUE } from "../lib/adminAuth.ts";

const rootHostGuard = "twilight-truth";

async function main(): Promise<void> {
  await import("./stub-server-only.mjs");
  const { loadEnvLocal } = await import("./load-env-local.mjs");
  await loadEnvLocal();
  const host = new URL(process.env.DATABASE_URL ?? "").hostname;
  if (host.includes(rootHostGuard)) {
    throw new Error("Refusing to verify against production");
  }

  const { NextRequest } = await import("next/server");
  const { PATCH } = await import("../app/api/offers/[offerId]/route");
  const { sql } = await import("../lib/db");
  const {
    assertNoDevFixtureResidue,
    cleanupDevFixturesOrThrow,
    removeDevFixtureResidue,
  } = await import("./dev-fixture-residue.ts");
  await removeDevFixtureResidue(sql, {
    plantPrefixes: ["adjust-"],
    partnerPrefixes: ["adjust-"],
  });
  const { parsePlantBody } = await import("../lib/plantValidation");
  const {
    PlantRemovalError,
    PLANT_ACTIVE_OFFER,
    PLANT_ASSIGNED_TO_POS,
    createPlant,
    deletePlant,
    getPlantByIdAsync,
  } = await import("../lib/plantStorage");
  const { createPlantSizeWithOpeningQuantity } = await import("../lib/plantVariantStorage");
  const { createSellableVariant } = await import("../lib/sellableVariantStorage");
  const { createPartner } = await import("../lib/partnerStorage");
  const { createPartnerLocation } = await import("../lib/partnerLocationStorage");
  const {
    OfferWriteError,
    appendFlowerOffer,
    createOrReusePlantOffer,
    getOfferById,
    readOffers,
    updateOffer,
  } = await import("../lib/offerStorage");
  const { isPlantPosEligibleOffer, isPosAssignableOffer } = await import("../lib/offerTypes");
  const { posAllowsNewCustomerPurchase } = await import("../lib/posOccupancy");

  const adminHeaders = {
    "content-type": "application/json",
    cookie: `${ADMIN_COOKIE}=${ADMIN_COOKIE_VALUE}`,
  };

  async function adminPatch(offerId: string, body: unknown) {
    const response = await PATCH(
      new NextRequest(`http://local.test/api/offers/${encodeURIComponent(offerId)}`, {
        method: "PATCH",
        headers: adminHeaders,
        body: JSON.stringify(body),
      }),
      { params: Promise.resolve({ offerId }) },
    );
    return { status: response.status, body: (await response.json()) as Record<string, unknown> };
  }

  const legacyAvailability = await sql`
    SELECT count(*)::int AS n
    FROM offers o
    WHERE o.sellable_variant_id IS NULL
      AND EXISTS (
        SELECT 1 FROM offer_availabilities a WHERE a.offer_id = o.id
      )
  `;
  assert.equal((legacyAvailability as { n: number }[])[0]?.n, 0);
  console.log("legacy offers have no availability rows");

  const tag = `adjust-${randomUUID().slice(0, 8)}`;
  const plantIds: string[] = [];
  const offerIds: string[] = [];
  const locationIds: string[] = [];
  const spotIds: string[] = [];
  let partnerId = "";

  function plantBody(name: string) {
    return parsePlantBody(
      {
        id: randomUUID(),
        name,
        subtitle: "Leaf",
        description: "A plant",
        currency: "ILS",
        images: ["https://example.com/p.jpg"],
        labels: ["indoor"],
        light: "Medium light",
        water: "Weekly",
        location: "Indoor",
        petFriendly: false,
        careInstructions: ["Water"],
        inventoryType: "plants",
      },
      { requireId: true },
    );
  }

  async function sizedPlant(name: string) {
    const parsed = plantBody(name);
    assert.equal(parsed.ok, true);
    if (!parsed.ok) throw new Error("plant body");
    const plant = await createPlant(parsed.plant);
    plantIds.push(plant.id);
    const sized = await createPlantSizeWithOpeningQuantity({
      plantId: plant.id,
      sizeLabel: "M",
      quantity: 0,
      supplierPrice: 10,
    });
    const sellable = await createSellableVariant({
      plantId: plant.id,
      plantSizeId: sized.variant.id,
      potId: null,
    });
    return { plantId: plant.id, variantId: sized.variant.id, sellableVariantId: sellable.sellableVariantId };
  }

  try {
    const partner = await createPartner({ id: randomUUID(), name: `${tag} partner` });
    partnerId = partner.id;
    const locA = await createPartnerLocation({
      id: randomUUID(),
      partnerId,
      name: `${tag} north`,
      address: "1 North",
      type: "cafe",
      partnerType: "cafe",
      payments: [],
      pickupDisabled: false,
      monthlyRevenue: 0,
      setupCost: 0,
      notes: "",
    });
    const locB = await createPartnerLocation({
      id: randomUUID(),
      partnerId,
      name: `${tag} south`,
      address: "2 South",
      type: "cafe",
      partnerType: "cafe",
      payments: [],
      pickupDisabled: false,
      monthlyRevenue: 0,
      setupCost: 0,
      notes: "",
    });
    locationIds.push(locA.id, locB.id);

    const legacyPlant = await sizedPlant(`${tag} legacy`);
    const legacyId = randomUUID();
    offerIds.push(legacyId);
    await sql`
      INSERT INTO offers (id, product_id, consumer_price, status, created_at)
      VALUES (${legacyId}, ${legacyPlant.plantId}, 40, 'active', now())
    `;
    const legacySpotId = randomUUID();
    spotIds.push(legacySpotId);
    await sql`
      INSERT INTO pos_spots (
        id, spot_name, partner_location_id, pos_name, spot_slug, current_offer_id, status, check_status, created_at
      ) VALUES (
        ${legacySpotId}::uuid,
        ${`${tag} legacy`},
        ${locA.id},
        ${`${tag} legacy`},
        ${`leg-${legacySpotId.slice(0, 8)}`},
        ${legacyId},
        'available',
        false,
        now()
      )
    `;
    const legacy = await getOfferById(legacyId);
    assert.ok(legacy);
    assert.equal(legacy.sellableVariantId, null);
    assert.equal(legacy.availabilities.length, 0);
    assert.equal(isPosAssignableOffer(legacy), true);
    assert.equal(isPlantPosEligibleOffer(legacy, locA.id), false);
    assert.equal(
      posAllowsNewCustomerPurchase({ status: "available", currentOfferId: legacyId }),
      true,
    );
    const legacyStock = await sql`
      SELECT quantity::int AS quantity
      FROM inventory
      WHERE variant_id = ${legacyPlant.variantId}::uuid
    `;
    assert.equal((legacyStock as { quantity: number }[])[0]?.quantity ?? 0, 0);
    const grantedLegacy = await sql`
      SELECT count(*)::int AS n
      FROM offer_availabilities
      WHERE offer_id = ${legacyId}
        AND partner_location_id = ${locB.id}
    `;
    assert.equal((grantedLegacy as { n: number }[])[0]?.n, 0);
    console.log("legacy offer stays purchasable at its POS with no catalog inventory");

    const flowerParsed = parsePlantBody(
      {
        id: randomUUID(),
        name: `${tag} flower`,
        currency: "ILS",
        inventoryType: "flowers",
      },
      { requireId: true },
    );
    assert.equal(flowerParsed.ok, true);
    if (!flowerParsed.ok) return;
    const flower = await createPlant(flowerParsed.plant);
    plantIds.push(flower.id);
    const flowerOffer = await appendFlowerOffer({
      productId: flower.id,
      consumerPrice: 15,
      status: "inactive",
    });
    offerIds.push(flowerOffer.id);
    const flowerOn = await updateOffer(flowerOffer.id, { status: "active" });
    assert.equal(flowerOn?.status, "active");
    assert.equal(flowerOn?.availabilities.length, 0);
    const flowerBlocked = await adminPatch(flowerOffer.id, {
      availabilities: [{ scope: "catalog", partnerLocationId: null }],
    });
    assert.equal(flowerBlocked.status, 400);
    console.log("flower offers unchanged");

    const reactivatePlant = await sizedPlant(`${tag} reactivate`);
    const created = await createOrReusePlantOffer({
      sellableVariantId: reactivatePlant.sellableVariantId,
      consumerPrice: 80,
      status: "inactive",
      availabilities: [{ scope: "partner_location", partnerLocationId: locA.id }],
    });
    offerIds.push(created.offer.id);
    const reactivated = await adminPatch(created.offer.id, {
      status: "active",
      availabilityMode: "all",
    });
    assert.equal(reactivated.status, 200, JSON.stringify(reactivated.body));
    const saved = await getOfferById(created.offer.id);
    assert.equal(saved?.status, "active");
    const locations = await sql`SELECT id FROM partner_locations`;
    const locationIdSet = new Set((locations as { id: string }[]).map((row) => row.id));
    assert.equal(saved?.availabilities.some((row) => row.scope === "catalog"), true);
    for (const locationId of locationIdSet) {
      assert.equal(
        saved?.availabilities.some(
          (row) => row.scope === "partner_location" && row.partnerLocationId === locationId,
        ),
        true,
        locationId,
      );
    }
    const stock = await sql`
      SELECT quantity::int AS quantity
      FROM inventory
      WHERE variant_id = ${reactivatePlant.variantId}::uuid
    `;
    assert.equal((stock as { quantity: number }[])[0]?.quantity ?? 0, 0);
    assert.equal(isPlantPosEligibleOffer(saved!, locA.id), true);
    assert.equal(isPlantPosEligibleOffer(saved!, locB.id), true);
    console.log("inactive offer reactivates across catalog and every partner location");

    const extra = await createPartnerLocation({
      id: randomUUID(),
      partnerId,
      name: `${tag} extra`,
      address: "3 Extra",
      type: "cafe",
      partnerType: "cafe",
      payments: [],
      pickupDisabled: false,
      monthlyRevenue: 0,
      setupCost: 0,
      notes: "",
    });
    locationIds.push(extra.id);
    const granted = await sql`
      SELECT count(*)::int AS n
      FROM offer_availabilities
      WHERE partner_location_id = ${extra.id}
        AND offer_id = ${created.offer.id}
    `;
    assert.equal((granted as { n: number }[])[0]?.n, 1);
    await sql`DELETE FROM partner_locations WHERE id = ${extra.id}`;
    locationIds.splice(locationIds.indexOf(extra.id), 1);
    const extraGone = await sql`SELECT id FROM partner_locations WHERE id = ${extra.id}`;
    assert.equal(extraGone.length, 0);
    const grantGone = await sql`
      SELECT count(*)::int AS n
      FROM offer_availabilities
      WHERE partner_location_id = ${extra.id}
    `;
    assert.equal((grantGone as { n: number }[])[0]?.n, 0);
    const kept = await getOfferById(created.offer.id);
    assert.equal(
      kept?.availabilities.some(
        (row) => row.scope === "partner_location" && row.partnerLocationId === locA.id,
      ),
      true,
    );

    const occupied = await createPartnerLocation({
      id: randomUUID(),
      partnerId,
      name: `${tag} occupied`,
      address: "4 Occupied",
      type: "cafe",
      partnerType: "cafe",
      payments: [],
      pickupDisabled: false,
      monthlyRevenue: 0,
      setupCost: 0,
      notes: "",
    });
    locationIds.push(occupied.id);
    const occupiedSpotId = randomUUID();
    spotIds.push(occupiedSpotId);
    await sql`
      INSERT INTO pos_spots (
        id, spot_name, partner_location_id, pos_name, spot_slug, current_offer_id, status, check_status, created_at
      ) VALUES (
        ${occupiedSpotId}::uuid,
        ${`${tag} occupied`},
        ${occupied.id},
        ${`${tag} occupied`},
        ${`occ-${occupiedSpotId.slice(0, 8)}`},
        ${legacyId},
        'available',
        false,
        now()
      )
    `;
    let deleteBlocked = false;
    try {
      await sql`DELETE FROM partner_locations WHERE id = ${occupied.id}`;
    } catch (error) {
      deleteBlocked = true;
      const code =
        error && typeof error === "object" && "code" in error ? String(error.code) : "";
      assert.ok(code === "23503" || /foreign key/i.test(String(error)));
    }
    assert.equal(deleteBlocked, true);
    const occupiedStill = await sql`SELECT id FROM partner_locations WHERE id = ${occupied.id}`;
    assert.equal(occupiedStill.length, 1);
    console.log("availability grants do not block location deletion; a POS spot still does");

    const activePlant = await sizedPlant(`${tag} active`);
    const activeOffer = await createOrReusePlantOffer({
      sellableVariantId: activePlant.sellableVariantId,
      consumerPrice: 90,
      status: "active",
      availabilities: [{ scope: "catalog" }],
    });
    offerIds.push(activeOffer.offer.id);
    await assert.rejects(
      () => deletePlant(activePlant.plantId),
      (error: unknown) => error instanceof PlantRemovalError && error.message === PLANT_ACTIVE_OFFER,
    );
    const activeStill = await getOfferById(activeOffer.offer.id);
    assert.equal(activeStill?.status, "active");
    assert.equal(activeStill?.adminHidden, false);
    console.log("active offer blocks plant removal");

    const assignedPlant = await sizedPlant(`${tag} assigned`);
    const assignedOffer = await createOrReusePlantOffer({
      sellableVariantId: assignedPlant.sellableVariantId,
      consumerPrice: 91,
      status: "inactive",
      availabilities: [],
    });
    offerIds.push(assignedOffer.offer.id);
    const assignedSpotId = randomUUID();
    spotIds.push(assignedSpotId);
    await sql`
      INSERT INTO pos_spots (
        id, spot_name, partner_location_id, pos_name, spot_slug, current_offer_id, status, check_status, created_at
      ) VALUES (
        ${assignedSpotId}::uuid,
        ${`${tag} assigned`},
        ${locA.id},
        ${`${tag} assigned`},
        ${`asg-${assignedSpotId.slice(0, 8)}`},
        ${assignedOffer.offer.id},
        'available',
        false,
        now()
      )
    `;
    await assert.rejects(
      () => deletePlant(assignedPlant.plantId),
      (error: unknown) =>
        error instanceof PlantRemovalError && error.message === PLANT_ASSIGNED_TO_POS,
    );
    const assignedStill = await sql`
      SELECT current_offer_id FROM pos_spots WHERE id = ${assignedSpotId}::uuid
    `;
    assert.equal(
      (assignedStill as { current_offer_id: string }[])[0]?.current_offer_id,
      assignedOffer.offer.id,
    );
    console.log("current POS assignment blocks plant removal");

    const clearPlant = await sizedPlant(`${tag} clear`);
    const clearOffer = await createOrReusePlantOffer({
      sellableVariantId: clearPlant.sellableVariantId,
      consumerPrice: 92,
      status: "inactive",
      availabilities: [{ scope: "partner_location", partnerLocationId: locA.id }],
    });
    const removed = await deletePlant(clearPlant.plantId);
    assert.equal(removed, true);
    assert.equal(await getPlantByIdAsync(clearPlant.plantId), undefined);
    const clearOfferGone = await sql`SELECT id FROM offers WHERE id = ${clearOffer.offer.id}`;
    assert.equal(clearOfferGone.length, 0);
    plantIds.splice(plantIds.indexOf(clearPlant.plantId), 1);
    console.log("inactive offer with no operational dependency is removed");

    const historyPlant = await sizedPlant(`${tag} history`);
    await sql`
      UPDATE plants SET catalog_published = true WHERE id = ${historyPlant.plantId}
    `;
    const historyOffer = await createOrReusePlantOffer({
      sellableVariantId: historyPlant.sellableVariantId,
      consumerPrice: 93,
      status: "inactive",
      availabilities: [
        { scope: "catalog" },
        { scope: "partner_location", partnerLocationId: locA.id },
      ],
    });
    offerIds.push(historyOffer.offer.id);
    await sql`
      INSERT INTO inventory_history (variant_id, delta, note)
      VALUES (${historyPlant.variantId}::uuid, 1, ${tag})
    `;
    const archived = await deletePlant(historyPlant.plantId);
    assert.equal(archived, true);
    assert.equal(await getPlantByIdAsync(historyPlant.plantId), undefined);
    const hiddenPlant = await sql`
      SELECT admin_hidden, catalog_published
      FROM plants
      WHERE id = ${historyPlant.plantId}
    `;
    const hiddenRow = (hiddenPlant as { admin_hidden: boolean; catalog_published: boolean }[])[0];
    assert.equal(hiddenRow?.admin_hidden, true);
    assert.equal(hiddenRow?.catalog_published, false);
    const historyLeft = await sql`
      SELECT count(*)::int AS n
      FROM inventory_history
      WHERE variant_id = ${historyPlant.variantId}::uuid
    `;
    assert.equal((historyLeft as { n: number }[])[0]?.n, 1);
    const hiddenOffer = await getOfferById(historyOffer.offer.id);
    assert.equal(hiddenOffer?.adminHidden, true);
    assert.equal(hiddenOffer?.availabilities.length, 0);
    const visible = await readOffers();
    assert.equal(visible.some((offer) => offer.id === historyOffer.offer.id), false);
    await assert.rejects(
      () => updateOffer(historyOffer.offer.id, { status: "active", availabilities: [{ scope: "catalog" }] }),
      (error: unknown) => error instanceof OfferWriteError,
    );
    await assert.rejects(
      () =>
        createOrReusePlantOffer({
          sellableVariantId: historyPlant.sellableVariantId,
          consumerPrice: 194,
          status: "active",
          availabilities: [{ scope: "catalog" }],
        }),
      (error: unknown) => error instanceof OfferWriteError,
    );
    const purchasable = await sql`
      SELECT count(*)::int AS n
      FROM offers o
      INNER JOIN plants p ON p.id = o.product_id
      WHERE o.id = ${historyOffer.offer.id}
        AND o.status = 'active'
        AND o.admin_hidden = false
        AND p.admin_hidden = false
        AND p.catalog_published = true
        AND EXISTS (
          SELECT 1
          FROM offer_availabilities a
          WHERE a.offer_id = o.id
            AND a.scope = 'catalog'
        )
    `;
    assert.equal((purchasable as { n: number }[])[0]?.n, 0);
    console.log("history keeps the plant hidden and its offers cannot be purchased");

    console.log("verify-admin-shop-adjustments: ok");
  } finally {
    await cleanupDevFixturesOrThrow("verify-admin-shop-adjustments", async () => {
      for (const spotId of spotIds) {
        await sql`DELETE FROM pos_spots WHERE id = ${spotId}::uuid`;
      }
      for (const offerId of offerIds) {
        await sql`DELETE FROM offer_availabilities WHERE offer_id = ${offerId}`;
        await sql`DELETE FROM offers WHERE id = ${offerId}`;
      }
      for (const plantId of plantIds) {
        await sql`
          DELETE FROM inventory_history
          WHERE variant_id IN (SELECT id FROM plant_variants WHERE plant_id = ${plantId})
        `;
        await sql`
          DELETE FROM offer_availabilities
          WHERE offer_id IN (SELECT id FROM offers WHERE product_id = ${plantId})
        `;
        await sql`DELETE FROM offers WHERE product_id = ${plantId}`;
        await sql`
          DELETE FROM inventory
          WHERE variant_id IN (SELECT id FROM plant_variants WHERE plant_id = ${plantId})
        `;
        await sql`
          DELETE FROM sellable_variants
          WHERE plant_variant_id IN (SELECT id FROM plant_variants WHERE plant_id = ${plantId})
        `;
        await sql`DELETE FROM plant_variants WHERE plant_id = ${plantId}`;
        await sql`DELETE FROM plants WHERE id = ${plantId}`;
      }
      if (locationIds.length > 0) {
        await sql`
          DELETE FROM offer_availabilities
          WHERE partner_location_id = ANY(${locationIds}::text[])
        `;
        await sql`DELETE FROM partner_locations WHERE id = ANY(${locationIds}::text[])`;
      }
      if (partnerId) {
        await sql`DELETE FROM partner_commission_tiers WHERE partner_id = ${partnerId}`;
        await sql`DELETE FROM partners WHERE id = ${partnerId}`;
      }
      await removeDevFixtureResidue(sql, {
        plantPrefixes: [tag],
        partnerPrefixes: [tag],
      });
      await assertNoDevFixtureResidue(sql);
    });
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
