/**
 * Ensure every real plant size has a no-pot sellable variant, and an active
 * Offer when that size already has an established no-pot selling price.
 *
 * A price is established only when it is already stored:
 * - on a no-pot Offer for that plant size, or
 * - on one legacy Offer for a plant that has exactly one S/M/L size.
 *
 * Pot Offers are not copied. A legacy price is not spread across multiple
 * sizes. Missing prices are reported and no price is invented.
 * Existing variants, Offer prices, legacy Offers, stock, and POS are kept.
 * New Offers use the default catalog and current partner-location availability.
 *
 * Development verification plants are skipped:
 * catalog-shop-verify-*, occ-*, offer-patch-*, sellable-*.
 *
 * Idempotent. Default is a dry run.
 *
 *   npx tsx scripts/bulk-no-pot-offers.ts
 *   npx tsx scripts/bulk-no-pot-offers.ts --apply
 *
 * A write to the production host (hostname contains "twilight-truth") also
 * requires --confirm-production. Dry runs stay read-only on every host.
 */

import assert from "node:assert/strict";

import { isPlantSizeLabel, type PlantSizeLabel } from "../lib/plantSizes.ts";

const PRODUCTION_HOST_MARK = "twilight-truth";

type Sql = (
  strings: TemplateStringsArray,
  ...values: unknown[]
) => Promise<unknown[]>;

type PriceSource = "no-pot-offer" | "legacy-offer";

export type EstablishedPrice =
  | { status: "price"; price: string; source: PriceSource }
  | { status: "missing" }
  | { status: "ambiguous"; detail: string };

/** Decide the no-pot price from stored Offers. Does not invent a price. */
export function establishedNoPotPrice(input: {
  variantPrices: { price: string; active: boolean }[];
  legacyPrices: string[];
  sizeCount: number;
}): EstablishedPrice {
  const active = unique(input.variantPrices.filter((row) => row.active).map((row) => row.price));
  if (active.length === 1) {
    return { status: "price", price: active[0] ?? "", source: "no-pot-offer" };
  }
  if (active.length > 1) {
    return { status: "ambiguous", detail: `active no-pot prices ${active.join(", ")}` };
  }
  const stored = unique(input.variantPrices.map((row) => row.price));
  if (stored.length === 1) {
    return { status: "price", price: stored[0] ?? "", source: "no-pot-offer" };
  }
  if (stored.length > 1) {
    return { status: "ambiguous", detail: `no-pot prices ${stored.join(", ")}` };
  }
  const legacy = unique(input.legacyPrices);
  if (input.sizeCount === 1 && legacy.length === 1) {
    return { status: "price", price: legacy[0] ?? "", source: "legacy-offer" };
  }
  if (input.sizeCount === 1 && legacy.length > 1) {
    return { status: "ambiguous", detail: `legacy prices ${legacy.join(", ")}` };
  }
  return { status: "missing" };
}

function unique(values: string[]): string[] {
  return [...new Set(values.map(normalizePrice))].sort();
}

function normalizePrice(value: string | number): string {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n < 0) return String(value);
  return n.toFixed(2);
}

function assertPriceRules(): void {
  assert.deepEqual(
    establishedNoPotPrice({
      variantPrices: [{ price: "80.00", active: true }],
      legacyPrices: ["90.00"],
      sizeCount: 1,
    }),
    { status: "price", price: "80.00", source: "no-pot-offer" },
  );
  assert.equal(
    establishedNoPotPrice({
      variantPrices: [
        { price: "69.00", active: true },
        { price: "100.00", active: true },
      ],
      legacyPrices: [],
      sizeCount: 1,
    }).status,
    "ambiguous",
  );
  assert.deepEqual(
    establishedNoPotPrice({
      variantPrices: [],
      legacyPrices: ["150.00"],
      sizeCount: 1,
    }),
    { status: "price", price: "150.00", source: "legacy-offer" },
  );
  assert.equal(
    establishedNoPotPrice({
      variantPrices: [],
      legacyPrices: ["180.00", "180.00"],
      sizeCount: 3,
    }).status,
    "missing",
  );
  assert.equal(
    establishedNoPotPrice({ variantPrices: [], legacyPrices: [], sizeCount: 1 }).status,
    "missing",
  );
}

function isVerificationPlant(name: string): boolean {
  return (
    name.startsWith("catalog-shop-verify") ||
    name.startsWith("occ-") ||
    name.startsWith("offer-patch") ||
    name.startsWith("sellable-") ||
    name.startsWith("s6-") ||
    name.startsWith("adjust-") ||
    name.startsWith("dim-") ||
    name.startsWith("catalog-cutover-") ||
    name.startsWith("catalog-cart-verify-") ||
    name.startsWith("catalog-admin-verify-") ||
    name.startsWith("catalog-pot-") ||
    name.startsWith("offer-sv-") ||
    name.startsWith("size-price-") ||
    name.startsWith("inv-b-") ||
    name.startsWith("ph-") ||
    name.startsWith("cyc-") ||
    name.startsWith("seg-")
  );
}

type SizeRow = {
  plant_id: string;
  plant_name: string;
  inventory_type: string | null;
  admin_hidden: boolean;
  catalog_published: boolean;
  plant_size_id: string;
  size_label: string;
  quantity: number;
  no_pot_variant_id: string | null;
};

type OfferRow = {
  id: string;
  product_id: string;
  sellable_variant_id: string | null;
  consumer_price: string;
  status: string;
  admin_hidden: boolean;
};

type AvailabilityRow = {
  offer_id: string;
  scope: string;
  partner_location_id: string | null;
};

function availabilityStamp(row: AvailabilityRow): string {
  return `${row.offer_id}|${row.scope}|${row.partner_location_id ?? ""}`;
}

async function main(): Promise<void> {
  assertPriceRules();
  const apply = process.argv.includes("--apply");
  const confirmProduction = process.argv.includes("--confirm-production");

  await import("./stub-server-only.mjs");
  const { loadEnvLocal } = await import("./load-env-local.mjs");
  await loadEnvLocal();
  const host = new URL(process.env.DATABASE_URL ?? "").hostname;
  if (!host) throw new Error("DATABASE_URL has no host");
  if (apply && host.includes(PRODUCTION_HOST_MARK) && !confirmProduction) {
    throw new Error("Refusing to write no-pot offers on production without --confirm-production");
  }

  const { sql } = (await import("../lib/db")) as { sql: Sql };
  const { SellableVariantWriteError, createSellableVariant } = await import(
    "../lib/sellableVariantStorage"
  );
  const { OfferWriteError, createOrReusePlantOffer, defaultPlantOfferAvailabilities } =
    await import("../lib/offerStorage");
  const { readCatalogShopCards, sortCatalogShopCardsByAvailability } = await import(
    "../lib/catalogShop"
  );

  console.log(`bulk-no-pot-offers: ${apply ? "apply" : "dry run"} on ${host}`);

  const sizes = (await sql`
    SELECT
      p.id AS plant_id,
      p.name AS plant_name,
      p.inventory_type,
      p.admin_hidden,
      p.catalog_published,
      pv.id::text AS plant_size_id,
      btrim(pv.size_label) AS size_label,
      COALESCE(i.quantity, 0)::int AS quantity,
      sv.id::text AS no_pot_variant_id
    FROM plant_variants pv
    INNER JOIN plants p ON p.id = pv.plant_id
    LEFT JOIN inventory i ON i.variant_id = pv.id
    LEFT JOIN sellable_variants sv
      ON sv.plant_variant_id = pv.id
     AND sv.pot_id IS NULL
    ORDER BY p.name, pv.id
  `) as SizeRow[];

  const offersBefore = (await sql`
    SELECT
      id,
      product_id,
      sellable_variant_id::text AS sellable_variant_id,
      consumer_price::text AS consumer_price,
      status,
      admin_hidden
    FROM offers
    ORDER BY id
  `) as OfferRow[];

  const availabilityBefore = (await sql`
    SELECT offer_id, scope, partner_location_id
    FROM offer_availabilities
    ORDER BY offer_id, scope, partner_location_id
  `) as AvailabilityRow[];

  const locations = (await sql`
    SELECT id FROM partner_locations ORDER BY name ASC, id ASC
  `) as { id: string }[];
  const requiredAvailability = new Set<string>([
    "catalog",
    ...locations.map((row) => `partner:${row.id}`),
  ]);

  const guardsBefore = await readGuards(sql);
  const verificationBefore = await verificationFingerprint(sql);

  const realSizes = sizes.filter(
    (size) =>
      size.inventory_type === "plants" &&
      size.admin_hidden !== true &&
      !isVerificationPlant(size.plant_name) &&
      isPlantSizeLabel(size.size_label),
  );
  const sizeCount = new Map<string, number>();
  for (const size of realSizes) {
    sizeCount.set(size.plant_id, (sizeCount.get(size.plant_id) ?? 0) + 1);
  }

  const offersByVariant = new Map<string, OfferRow[]>();
  const legacyByPlant = new Map<string, string[]>();
  for (const offer of offersBefore) {
    if (offer.admin_hidden === true) continue;
    if (offer.sellable_variant_id) {
      const list = offersByVariant.get(offer.sellable_variant_id) ?? [];
      list.push(offer);
      offersByVariant.set(offer.sellable_variant_id, list);
    } else {
      const list = legacyByPlant.get(offer.product_id) ?? [];
      list.push(offer.consumer_price);
      legacyByPlant.set(offer.product_id, list);
    }
  }
  const availabilityByOffer = new Map<string, Set<string>>();
  for (const row of availabilityBefore) {
    const key = row.scope === "catalog" ? "catalog" : `partner:${row.partner_location_id ?? ""}`;
    const keys = availabilityByOffer.get(row.offer_id) ?? new Set<string>();
    keys.add(key);
    availabilityByOffer.set(row.offer_id, keys);
  }

  const createdVariants: string[] = [];
  const createdOffers: string[] = [];
  const reusedOffers: string[] = [];
  const preservedOffers: string[] = [];
  const missingPrices: { plant: string; size: string }[] = [];
  const ambiguous: { plant: string; size: string; detail: string }[] = [];
  const failures: { plant: string; size: string; message: string }[] = [];
  const activatedOfferIds = new Set<string>();

  for (const size of realSizes) {
    const label = size.size_label as PlantSizeLabel;
    const decision = establishedNoPotPrice({
      variantPrices: (size.no_pot_variant_id
        ? (offersByVariant.get(size.no_pot_variant_id) ?? [])
        : []
      ).map((offer) => ({
        price: offer.consumer_price,
        active: offer.status === "active",
      })),
      legacyPrices: legacyByPlant.get(size.plant_id) ?? [],
      sizeCount: sizeCount.get(size.plant_id) ?? 0,
    });

    if (decision.status === "missing") missingPrices.push({ plant: size.plant_name, size: label });
    if (decision.status === "ambiguous") {
      ambiguous.push({ plant: size.plant_name, size: label, detail: decision.detail });
    }

    const activeOffer = size.no_pot_variant_id
      ? (offersByVariant.get(size.no_pot_variant_id) ?? []).find((offer) => offer.status === "active")
      : undefined;
    const activeKeys = activeOffer ? availabilityByOffer.get(activeOffer.id) : undefined;
    const availabilityComplete =
      activeOffer != null &&
      [...requiredAvailability].every((key) => activeKeys?.has(key) === true);

    if (!apply) {
      if (!size.no_pot_variant_id) createdVariants.push(`${size.plant_name} ${label}`);
      if (activeOffer && availabilityComplete) preservedOffers.push(`${size.plant_name} ${label}`);
      else if (decision.status === "price" && !activeOffer) {
        createdOffers.push(`${size.plant_name} ${label} ${decision.price} (${decision.source})`);
      } else if (activeOffer && !availabilityComplete && decision.status === "price") {
        reusedOffers.push(`${size.plant_name} ${label} ${decision.price}`);
      }
      continue;
    }

    let variantId = size.no_pot_variant_id;
    if (!variantId) {
      try {
        const created = await createSellableVariant({
          plantId: size.plant_id,
          plantSizeId: size.plant_size_id,
          potId: null,
        });
        variantId = created.sellableVariantId;
        createdVariants.push(`${size.plant_name} ${label}`);
      } catch (error) {
        if (error instanceof SellableVariantWriteError && error.code === "duplicate") {
          variantId = error.existingSellableVariantId ?? null;
        } else {
          failures.push({
            plant: size.plant_name,
            size: label,
            message: error instanceof Error ? error.message : String(error),
          });
          continue;
        }
      }
    }
    if (!variantId) {
      failures.push({ plant: size.plant_name, size: label, message: "No-pot variant was not created" });
      continue;
    }

    if (activeOffer && availabilityComplete) {
      preservedOffers.push(`${size.plant_name} ${label} ${normalizePrice(activeOffer.consumer_price)}`);
      continue;
    }
    if (decision.status !== "price") continue;

    const existingAtPrice = (offersByVariant.get(variantId) ?? []).find(
      (offer) => normalizePrice(offer.consumer_price) === decision.price,
    );
    if (existingAtPrice && existingAtPrice.status !== "active") {
      activatedOfferIds.add(existingAtPrice.id);
    }

    try {
      const availabilities = await defaultPlantOfferAvailabilities();
      const result = await createOrReusePlantOffer({
        sellableVariantId: variantId,
        consumerPrice: Number(decision.price),
        status: "active",
        availabilities,
        productId: size.plant_id,
        inventoryType: "plants",
      });
      const line = `${size.plant_name} ${label} ${decision.price} (${decision.source})`;
      if (result.reused) reusedOffers.push(line);
      else createdOffers.push(line);
    } catch (error) {
      if (error instanceof OfferWriteError) {
        failures.push({ plant: size.plant_name, size: label, message: `${error.code}: ${error.message}` });
      } else {
        failures.push({
          plant: size.plant_name,
          size: label,
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }

  if (apply) {
    const offersAfter = (await sql`
      SELECT
        id,
        product_id,
        sellable_variant_id::text AS sellable_variant_id,
        consumer_price::text AS consumer_price,
        status,
        admin_hidden
      FROM offers
      ORDER BY id
    `) as OfferRow[];
    const afterById = new Map(offersAfter.map((row) => [row.id, row]));
    for (const before of offersBefore) {
      const after = afterById.get(before.id);
      if (!after) throw new Error(`Safety check failed: offer ${before.id} disappeared`);
      const priceSame = normalizePrice(before.consumer_price) === normalizePrice(after.consumer_price);
      const identitySame =
        before.product_id === after.product_id &&
        (before.sellable_variant_id ?? "") === (after.sellable_variant_id ?? "") &&
        before.admin_hidden === after.admin_hidden;
      const statusSame = before.status === after.status;
      const activated =
        activatedOfferIds.has(before.id) && before.status === "inactive" && after.status === "active";
      if (!priceSame || !identitySame || (!statusSame && !activated)) {
        throw new Error(`Safety check failed: existing offer ${before.id} changed`);
      }
    }

    const availabilityAfter = (await sql`
      SELECT offer_id, scope, partner_location_id
      FROM offer_availabilities
    `) as AvailabilityRow[];
    const afterAvailability = new Set(availabilityAfter.map(availabilityStamp));
    for (const row of availabilityBefore) {
      if (!afterAvailability.has(availabilityStamp(row))) {
        throw new Error("Safety check failed: an existing availability row was removed");
      }
    }

    const guardsAfter = await readGuards(sql);
    for (const key of Object.keys(guardsBefore)) {
      if (guardsBefore[key] !== guardsAfter[key]) {
        throw new Error(`Safety check failed: ${key} changed`);
      }
    }
    if ((await verificationFingerprint(sql)) !== verificationBefore) {
      throw new Error("Safety check failed: a development verification plant changed");
    }

    const missingVariants = (await sql`
      SELECT p.name, btrim(pv.size_label) AS size_label
      FROM plant_variants pv
      INNER JOIN plants p ON p.id = pv.plant_id
      WHERE p.inventory_type = 'plants'
        AND p.admin_hidden = false
        AND p.name NOT LIKE 'catalog-shop-verify%'
        AND p.name NOT LIKE 'occ-%'
        AND p.name NOT LIKE 'offer-patch%'
        AND p.name NOT LIKE 'sellable-%'
        AND btrim(pv.size_label) IN ('S', 'M', 'L')
        AND NOT EXISTS (
          SELECT 1 FROM sellable_variants sv
          WHERE sv.plant_variant_id = pv.id AND sv.pot_id IS NULL
        )
    `) as { name: string; size_label: string }[];
    if (missingVariants.length > 0) {
      throw new Error(
        `Safety check failed: ${missingVariants.length} real sizes still have no no-pot variant`,
      );
    }

    const duplicateOffers = (await sql`
      SELECT sv.id
      FROM sellable_variants sv
      INNER JOIN offers o
        ON o.sellable_variant_id = sv.id
       AND o.status = 'active'
       AND o.admin_hidden = false
      INNER JOIN offer_availabilities a
        ON a.offer_id = o.id
       AND a.scope = 'catalog'
      WHERE sv.pot_id IS NULL
      GROUP BY sv.id
      HAVING count(DISTINCT o.id) > 1
    `) as unknown[];
    if (duplicateOffers.length > 0) {
      throw new Error("Safety check failed: a no-pot variant has more than one active catalog offer");
    }
  }

  const cards = sortCatalogShopCardsByAvailability(await readCatalogShopCards());
  let sortHolds = true;
  let seenUnavailable = false;
  for (const card of cards) {
    if (!card.unavailable && seenUnavailable) sortHolds = false;
    if (card.unavailable) seenUnavailable = true;
  }
  const cardsById = new Map(cards.map((card) => [card.id, card]));

  console.log("");
  console.log(`No-pot variants ${apply ? "created" : "to create"}: ${createdVariants.length}`);
  for (const line of createdVariants) console.log(`- ${line}`);
  console.log(`Offers ${apply ? "created" : "to create"}: ${createdOffers.length}`);
  for (const line of createdOffers) console.log(`- ${line}`);
  console.log(`Offers reused or completed: ${reusedOffers.length}`);
  for (const line of reusedOffers) console.log(`- ${line}`);
  console.log(`Existing no-pot offers preserved: ${preservedOffers.length}`);

  console.log("");
  console.log(`Plant sizes requiring a price: ${missingPrices.length}`);
  for (const row of missingPrices) console.log(`- ${row.plant} ${row.size}`);
  console.log(`Ambiguous prices: ${ambiguous.length}`);
  for (const row of ambiguous) console.log(`- ${row.plant} ${row.size}: ${row.detail}`);
  console.log(`Validation failures: ${failures.length}`);
  for (const row of failures) console.log(`- ${row.plant} ${row.size}: ${row.message}`);

  const excludedPlants = new Map<string, { name: string; reasons: Set<string> }>();
  const remember = (id: string, name: string, reason: string) => {
    const current = excludedPlants.get(id) ?? { name, reasons: new Set<string>() };
    current.reasons.add(reason);
    excludedPlants.set(id, current);
  };
  const plants = (await sql`
    SELECT id, name, inventory_type, admin_hidden, catalog_published
    FROM plants
    ORDER BY name
  `) as {
    id: string;
    name: string;
    inventory_type: string | null;
    admin_hidden: boolean;
    catalog_published: boolean;
  }[];
  for (const plant of plants) {
    if (isVerificationPlant(plant.name)) {
      remember(plant.id, plant.name, "development verification plant");
      continue;
    }
    if (plant.inventory_type === "flowers") {
      remember(plant.id, plant.name, "flowers are not published to the catalog");
      continue;
    }
    if (plant.admin_hidden === true) {
      remember(plant.id, plant.name, "removed from admin and the catalog");
    }
    if (plant.catalog_published !== true) {
      remember(plant.id, plant.name, "catalog publication is off");
    }
  }

  console.log("");
  console.log("Catalog availability for real plants");
  const reported = new Set<string>();
  for (const size of realSizes) {
    if (reported.has(size.plant_id)) continue;
    reported.add(size.plant_id);
    const card = cardsById.get(size.plant_id);
    const plantSizes = realSizes.filter((row) => row.plant_id === size.plant_id);
    const stock = plantSizes.map((row) => `${row.size_label}:${row.quantity}`).join(", ");
    if (!card) {
      const reasons = [...(excludedPlants.get(size.plant_id)?.reasons ?? new Set<string>())];
      console.log(`- ${size.plant_name}: excluded (${reasons.join("; ") || "not in the shop"}) [${stock}]`);
      continue;
    }
    console.log(
      `- ${size.plant_name}: ${card.unavailable ? "visible, unavailable" : "purchasable"} [${stock}]`,
    );
  }

  console.log("");
  console.log("Publication rules that still exclude plants");
  console.log("The shop lists plants with catalog publication on, not hidden, and inventory type plants.");
  console.log("Zero warehouse stock stays visible and is sorted after purchasable plants.");
  console.log(`Existing availability sort holds: ${sortHolds ? "yes" : "no"}`);
  for (const plant of excludedPlants.values()) {
    if (plant.reasons.has("development verification plant")) continue;
    console.log(`- ${plant.name}: ${[...plant.reasons].join("; ")}`);
  }

  if (failures.length > 0 || ambiguous.length > 0 || (apply && !sortHolds)) {
    process.exitCode = 1;
  }
}

async function readGuards(sql: Sql): Promise<Record<string, string>> {
  const inventory = await sql`
    SELECT variant_id::text AS variant_id, quantity::text AS quantity
    FROM inventory
    ORDER BY variant_id
  `;
  const potInventory = await sql`
    SELECT pot_id::text AS pot_id, quantity::text AS quantity
    FROM pot_inventory
    ORDER BY pot_id
  `;
  const pos = await sql`
    SELECT
      id::text AS id,
      coalesce(plant_variant_id::text, '') AS plant_variant_id,
      coalesce(pot_id::text, '') AS pot_id,
      coalesce(current_offer_id::text, '') AS current_offer_id
    FROM pos_spots
    ORDER BY id
  `;
  const plants = await sql`
    SELECT id, catalog_published, admin_hidden, inventory_type
    FROM plants
    ORDER BY id
  `;
  const counts = await sql`
    SELECT
      (SELECT count(*)::int FROM order_items) AS order_items,
      (SELECT count(*)::int FROM placement_segments) AS placement_segments,
      (SELECT count(*)::int FROM placement_cycles) AS placement_cycles,
      (SELECT count(*)::int FROM plant_variants) AS plant_variants,
      (SELECT count(*)::int FROM pots) AS pots
  `;
  return {
    inventory: JSON.stringify(inventory),
    potInventory: JSON.stringify(potInventory),
    pos: JSON.stringify(pos),
    plants: JSON.stringify(plants),
    counts: JSON.stringify(counts[0] ?? {}),
  };
}

async function verificationFingerprint(sql: Sql): Promise<string> {
  const rows = await sql`
    SELECT
      p.id,
      (SELECT count(*)::int FROM plant_variants pv WHERE pv.plant_id = p.id) AS sizes,
      (SELECT count(*)::int FROM sellable_variants sv
        INNER JOIN plant_variants pv ON pv.id = sv.plant_variant_id
        WHERE pv.plant_id = p.id) AS variants,
      (SELECT count(*)::int FROM offers o WHERE o.product_id = p.id) AS offers
    FROM plants p
    WHERE p.name LIKE 'catalog-shop-verify%'
       OR p.name LIKE 'occ-%'
       OR p.name LIKE 'offer-patch%'
       OR p.name LIKE 'sellable-%'
    ORDER BY p.id
  `;
  return JSON.stringify(rows);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exitCode = 1;
});
