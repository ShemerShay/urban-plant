/**
 * Create missing plant–pot sellable variants from pot diameter.
 *
 * Applied independently to every existing S/M/L plant size. No new sizes.
 * - S: pots.diameter_cm is 14 or 15
 * - M: pots.diameter_cm >= 19
 * - L: pots.diameter_cm >= 22
 *
 * NULL diameters are skipped. Exact existing variants are left unchanged.
 * Creation goes through createSellableVariant, so uniqueness, active pots,
 * and flower plants follow that function. Offers, prices, inventory, and
 * POS assignments are not written.
 *
 * Idempotent. Default is a dry run.
 *
 *   npx tsx scripts/bulk-catalog-variants.ts
 *   npx tsx scripts/bulk-catalog-variants.ts --apply
 *
 * Development verification plants are skipped (catalog-shop-verify-*, occ-*,
 * offer-patch-*, sellable-*, and the other verifier prefixes).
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

type PlantSizeRow = {
  plant_id: string;
  plant_name: string;
  inventory_type: string | null;
  admin_hidden: boolean;
  plant_size_id: string;
  size_label: string;
};

type PotRow = {
  id: string;
  name: string;
  name_he: string | null;
  diameter_cm: string | number | null;
  active: boolean;
};

type ExistingVariantRow = {
  id: string;
  plant_variant_id: string;
  pot_id: string | null;
  updated_at: string | Date;
};

type Pair = {
  plantId: string;
  plantName: string;
  inventoryType: string | null;
  adminHidden: boolean;
  plantSizeId: string;
  sizeLabel: PlantSizeLabel;
  potId: string;
  potName: string;
  diameterCm: number;
  potActive: boolean;
  existingSellableVariantId: string | null;
};

type Failure = {
  plantName: string;
  sizeLabel: string;
  plantSizeId: string;
  potName: string;
  potId: string;
  code: string;
  message: string;
};

/** Diameter rules. Numeric(6,2) values such as 14.00 compare exactly in JS. */
export function potCompatibleWithSize(size: PlantSizeLabel, diameterCm: number): boolean {
  if (size === "S") return diameterCm === 14 || diameterCm === 15;
  if (size === "M") return diameterCm >= 19;
  return diameterCm >= 22;
}

function assertRules(): void {
  assert.equal(potCompatibleWithSize("S", 14), true);
  assert.equal(potCompatibleWithSize("S", 15), true);
  assert.equal(potCompatibleWithSize("S", Number("14.00")), true);
  assert.equal(potCompatibleWithSize("S", 13), false);
  assert.equal(potCompatibleWithSize("S", 16), false);
  assert.equal(potCompatibleWithSize("S", 19), false);
  assert.equal(potCompatibleWithSize("M", 18), false);
  assert.equal(potCompatibleWithSize("M", 19), true);
  assert.equal(potCompatibleWithSize("M", 21.5), true);
  assert.equal(potCompatibleWithSize("M", 22), true);
  assert.equal(potCompatibleWithSize("L", 21), false);
  assert.equal(potCompatibleWithSize("L", 21.99), false);
  assert.equal(potCompatibleWithSize("L", 22), true);
  assert.equal(potCompatibleWithSize("L", 23), true);
}

function parseDiameter(value: string | number | null): number | null {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

function stamp(row: ExistingVariantRow): string {
  const updated = new Date(row.updated_at);
  const updatedText = Number.isNaN(updated.getTime()) ? String(row.updated_at) : updated.toISOString();
  return `${row.id}|${row.plant_variant_id}|${row.pot_id ?? ""}|${updatedText}`;
}

function pairKey(plantSizeId: string, potId: string): string {
  return `${plantSizeId}|${potId}`;
}

function sizeOrder(label: string): number {
  if (label === "S") return 0;
  if (label === "M") return 1;
  if (label === "L") return 2;
  return 9;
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

function blockedReason(pair: Pair): { code: string; message: string } | null {
  if (pair.adminHidden) {
    return { code: "plant_not_found", message: "Plant not found" };
  }
  if (isVerificationPlant(pair.plantName)) {
    return { code: "verification_fixture", message: "Development verification plant" };
  }
  if (pair.inventoryType === "flowers") {
    return { code: "flower_plant", message: "Flower plants cannot have variants" };
  }
  if (pair.potActive === false) {
    return { code: "inactive_pot", message: "Choose an active pot" };
  }
  return null;
}

async function readSnapshot(sql: Sql): Promise<{
  sellable: ExistingVariantRow[];
  guards: Record<string, string>;
}> {
  const sellable = (await sql`
    SELECT
      id::text AS id,
      plant_variant_id::text AS plant_variant_id,
      pot_id::text AS pot_id,
      updated_at
    FROM sellable_variants
    ORDER BY id
  `) as ExistingVariantRow[];

  const offers = (await sql`
    SELECT
      id::text AS id,
      coalesce(sellable_variant_id::text, '') AS sellable_variant_id,
      status,
      consumer_price::text AS consumer_price,
      admin_hidden
    FROM offers
    ORDER BY id
  `) as Record<string, unknown>[];

  const inventory = (await sql`
    SELECT variant_id::text AS variant_id, quantity::text AS quantity
    FROM inventory
    ORDER BY variant_id
  `) as Record<string, unknown>[];

  const potInventory = (await sql`
    SELECT pot_id::text AS pot_id, quantity::text AS quantity
    FROM pot_inventory
    ORDER BY pot_id
  `) as Record<string, unknown>[];

  const pos = (await sql`
    SELECT
      id::text AS id,
      coalesce(plant_variant_id::text, '') AS plant_variant_id,
      coalesce(pot_id::text, '') AS pot_id,
      coalesce(current_offer_id::text, '') AS current_offer_id
    FROM pos_spots
    ORDER BY id
  `) as Record<string, unknown>[];

  const counts = (await sql`
    SELECT
      (SELECT count(*)::int FROM order_items) AS order_items,
      (SELECT count(*)::int FROM placement_segments) AS placement_segments,
      (SELECT count(*)::int FROM placement_cycles) AS placement_cycles,
      (SELECT count(*)::int FROM catalog_stock_holds) AS catalog_stock_holds,
      (SELECT count(*)::int FROM plant_variants) AS plant_variants,
      (SELECT count(*)::int FROM pots) AS pots
  `) as Record<string, unknown>[];

  return {
    sellable,
    guards: {
      offers: JSON.stringify(offers),
      inventory: JSON.stringify(inventory),
      potInventory: JSON.stringify(potInventory),
      pos: JSON.stringify(pos),
      counts: JSON.stringify(counts[0] ?? {}),
    },
  };
}

function assertGuardsUnchanged(
  before: Record<string, string>,
  after: Record<string, string>,
): void {
  for (const key of Object.keys(before)) {
    if (before[key] !== after[key]) {
      throw new Error(`Safety check failed: ${key} changed during variant creation`);
    }
  }
}

function assertExistingVariantsUnchanged(
  before: ExistingVariantRow[],
  after: ExistingVariantRow[],
): void {
  const afterById = new Map(after.map((row) => [row.id, row]));
  const drifted: string[] = [];
  for (const row of before) {
    const next = afterById.get(row.id);
    if (!next || stamp(next) !== stamp(row)) drifted.push(row.id);
  }
  if (drifted.length > 0) {
    throw new Error(
      `Safety check failed: ${drifted.length} existing sellable variants changed`,
    );
  }
}

async function main(): Promise<void> {
  assertRules();
  const apply = process.argv.includes("--apply");
  const confirmProduction = process.argv.includes("--confirm-production");

  await import("./stub-server-only.mjs");
  const { loadEnvLocal } = await import("./load-env-local.mjs");
  await loadEnvLocal();
  const host = new URL(process.env.DATABASE_URL ?? "").hostname;
  if (!host) throw new Error("DATABASE_URL has no host");
  if (apply && host.includes(PRODUCTION_HOST_MARK) && !confirmProduction) {
    throw new Error(
      "Refusing to write sellable variants on production without --confirm-production",
    );
  }

  const { sql } = (await import("../lib/db")) as { sql: Sql };
  const { SellableVariantWriteError, createSellableVariant } = await import(
    "../lib/sellableVariantStorage"
  );

  console.log(`bulk-catalog-variants: ${apply ? "apply" : "dry run"} on ${host}`);

  const before = await readSnapshot(sql);
  const existingByPair = new Map<string, string>();
  for (const row of before.sellable) {
    if (!row.pot_id) continue;
    existingByPair.set(pairKey(row.plant_variant_id, row.pot_id), row.id);
  }

  const sizes = (await sql`
    SELECT
      p.id AS plant_id,
      p.name AS plant_name,
      p.inventory_type,
      p.admin_hidden,
      pv.id::text AS plant_size_id,
      btrim(pv.size_label) AS size_label
    FROM plant_variants pv
    INNER JOIN plants p ON p.id = pv.plant_id
    ORDER BY p.name, pv.id
  `) as PlantSizeRow[];

  const pots = (await sql`
    SELECT
      id::text AS id,
      name,
      name_he,
      diameter_cm,
      active
    FROM pots
    ORDER BY name, id
  `) as PotRow[];

  const nullDiameter = pots.filter((pot) => parseDiameter(pot.diameter_cm) == null);
  const unreadableDiameter = pots.filter(
    (pot) => pot.diameter_cm != null && pot.diameter_cm !== "" && parseDiameter(pot.diameter_cm) == null,
  );
  const sizedPots = pots.flatMap((pot) => {
    const diameterCm = parseDiameter(pot.diameter_cm);
    return diameterCm == null ? [] : [{ pot, diameterCm }];
  });
  const unusedDiameterPots = sizedPots.filter(
    ({ diameterCm }) =>
      !potCompatibleWithSize("S", diameterCm) &&
      !potCompatibleWithSize("M", diameterCm) &&
      !potCompatibleWithSize("L", diameterCm),
  );

  const otherSizes = sizes.filter((size) => !isPlantSizeLabel(size.size_label));
  const catalogSizes = sizes.filter((size): size is PlantSizeRow & { size_label: PlantSizeLabel } =>
    isPlantSizeLabel(size.size_label),
  );

  const pairs: Pair[] = [];
  for (const size of catalogSizes) {
    for (const { pot, diameterCm } of sizedPots) {
      if (!potCompatibleWithSize(size.size_label, diameterCm)) continue;
      const key = pairKey(size.plant_size_id, pot.id);
      pairs.push({
        plantId: size.plant_id,
        plantName: size.plant_name,
        inventoryType: size.inventory_type,
        adminHidden: size.admin_hidden === true,
        plantSizeId: size.plant_size_id,
        sizeLabel: size.size_label,
        potId: pot.id,
        potName: pot.name,
        diameterCm,
        potActive: pot.active !== false,
        existingSellableVariantId: existingByPair.get(key) ?? null,
      });
    }
  }

  const preserved = pairs.filter((pair) => pair.existingSellableVariantId);
  const missing = pairs.filter((pair) => !pair.existingSellableVariantId);
  const failures: Failure[] = [];
  const created: Pair[] = [];

  if (apply) {
    let seen = 0;
    for (const pair of missing) {
      seen += 1;
      try {
        await createSellableVariant({
          plantId: pair.plantId,
          plantSizeId: pair.plantSizeId,
          potId: pair.potId,
        });
        created.push(pair);
      } catch (error) {
        if (error instanceof SellableVariantWriteError && error.code === "duplicate") {
          pair.existingSellableVariantId = error.existingSellableVariantId ?? "existing";
          preserved.push(pair);
        } else {
          const code = error instanceof SellableVariantWriteError ? error.code : "unexpected";
          const message = error instanceof Error ? error.message : String(error);
          failures.push({
            plantName: pair.plantName,
            sizeLabel: pair.sizeLabel,
            plantSizeId: pair.plantSizeId,
            potName: pair.potName,
            potId: pair.potId,
            code,
            message,
          });
        }
      }
      if (seen % 25 === 0 || seen === missing.length) {
        console.log(
          `bulk-catalog-variants: processed ${seen}/${missing.length} missing combinations`,
        );
      }
    }
  } else {
    for (const pair of missing) {
      const blocked = blockedReason(pair);
      if (!blocked) continue;
      failures.push({
        plantName: pair.plantName,
        sizeLabel: pair.sizeLabel,
        plantSizeId: pair.plantSizeId,
        potName: pair.potName,
        potId: pair.potId,
        code: blocked.code,
        message: blocked.message,
      });
    }
  }

  const after = await readSnapshot(sql);
  if (apply) {
    assertGuardsUnchanged(before.guards, after.guards);
    assertExistingVariantsUnchanged(before.sellable, after.sellable);
    if (after.sellable.length !== before.sellable.length + created.length) {
      throw new Error(
        `Sellable variant count went from ${before.sellable.length} to ${after.sellable.length}, expected ${before.sellable.length + created.length}`,
      );
    }
  }

  const afterPairs = new Set(
    after.sellable
      .filter((row) => row.pot_id)
      .map((row) => pairKey(row.plant_variant_id, row.pot_id as string)),
  );
  const stillMissingEligible = pairs.filter((pair) => {
    if (afterPairs.has(pairKey(pair.plantSizeId, pair.potId))) return false;
    return blockedReason(pair) == null;
  });

  const bucketKey = (plantName: string, sizeLabel: string, plantSizeId: string) =>
    `${plantName}\t${sizeLabel}\t${plantSizeId}`;
  const buckets = new Map<
    string,
    { plantName: string; sizeLabel: string; plantSizeId: string; preserved: number; created: number; failed: number }
  >();
  const ensureBucket = (plantName: string, sizeLabel: string, plantSizeId: string) => {
    const key = bucketKey(plantName, sizeLabel, plantSizeId);
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { plantName, sizeLabel, plantSizeId, preserved: 0, created: 0, failed: 0 };
      buckets.set(key, bucket);
    }
    return bucket;
  };
  for (const pair of preserved) {
    ensureBucket(pair.plantName, pair.sizeLabel, pair.plantSizeId).preserved += 1;
  }
  for (const pair of created) {
    ensureBucket(pair.plantName, pair.sizeLabel, pair.plantSizeId).created += 1;
  }
  for (const failure of failures) {
    ensureBucket(failure.plantName, failure.sizeLabel, failure.plantSizeId).failed += 1;
  }
  for (const size of catalogSizes) {
    ensureBucket(size.plant_name, size.size_label, size.plant_size_id);
  }

  const rows = [...buckets.values()].sort((a, b) => {
    const byName = a.plantName.localeCompare(b.plantName);
    if (byName !== 0) return byName;
    const bySize = sizeOrder(a.sizeLabel) - sizeOrder(b.sizeLabel);
    if (bySize !== 0) return bySize;
    return a.plantSizeId.localeCompare(b.plantSizeId);
  });

  console.log("");
  console.log("Plant size results");
  console.log(
    `plant\tsize\texisting compatible preserved\t${apply ? "created" : "would create"}\tvalidation failures`,
  );
  for (const row of rows) {
    const createdCount = apply ? row.created : expectedCreates(row, pairs, failures);
    console.log(
      `${row.plantName}\t${row.sizeLabel}\t${row.preserved}\t${createdCount}\t${row.failed}`,
    );
  }

  console.log("");
  console.log(`Sellable variants before: ${before.sellable.length}`);
  console.log(
    `Sellable variants after: ${apply ? after.sellable.length : before.sellable.length}`,
  );
  console.log(`Existing variants preserved: ${before.sellable.length}`);
  console.log(`Compatible combinations already present: ${preserved.length}`);
  console.log(`New variants created: ${apply ? created.length : 0}`);
  if (!apply) {
    const wouldCreate = missing.filter((pair) => blockedReason(pair) == null).length;
    console.log(`Would create: ${wouldCreate}`);
  }

  console.log("");
  console.log(`Pots skipped (NULL or unreadable diameter): ${nullDiameter.length}`);
  for (const pot of nullDiameter) {
    const label = pot.name_he ? `${pot.name} / ${pot.name_he}` : pot.name;
    console.log(`- ${label}`);
  }
  if (unreadableDiameter.length > 0) {
    console.log(`Unreadable diameter values: ${unreadableDiameter.length}`);
  }

  console.log("");
  console.log(`Pots with a diameter that matches no size rule: ${unusedDiameterPots.length}`);
  for (const { pot, diameterCm } of unusedDiameterPots) {
    console.log(`- ${pot.name}: ${diameterCm} cm`);
  }

  if (otherSizes.length > 0) {
    console.log("");
    console.log(`Plant sizes left unchanged (not S/M/L): ${otherSizes.length}`);
    for (const size of otherSizes) {
      console.log(`- ${size.plant_name}: ${size.size_label || "(blank)"}`);
    }
  }

  console.log("");
  console.log(`Validation failures: ${failures.length}`);
  const failureGroups = new Map<string, Failure[]>();
  for (const failure of failures) {
    const key = `${failure.code}: ${failure.message}`;
    const group = failureGroups.get(key) ?? [];
    group.push(failure);
    failureGroups.set(key, group);
  }
  for (const [key, group] of failureGroups) {
    const plants = [...new Set(group.map((failure) => failure.plantName))].sort();
    const potsInGroup = [...new Set(group.map((failure) => failure.potName))].sort();
    console.log(`- ${key} (${group.length})`);
    console.log(`  plants: ${plants.join(", ") || "(none)"}`);
    console.log(`  pots: ${potsInGroup.join(", ") || "(none)"}`);
  }

  console.log("");
  console.log(`Eligible combinations still missing: ${stillMissingEligible.length}`);
  if (apply) {
    console.log("Offers, inventory, pot inventory, POS, orders, placements, plant sizes, and pots: unchanged");
    console.log("Pre-existing sellable variants: unchanged");
  }

  const unexpected = failures.filter((failure) => failure.code === "unexpected");
  if (unexpected.length > 0 || (apply && stillMissingEligible.length > 0)) {
    process.exitCode = 1;
  }
}

function expectedCreates(
  row: { plantSizeId: string },
  pairs: Pair[],
  failures: Failure[],
): number {
  const failed = new Set(failures.filter((failure) => failure.plantSizeId === row.plantSizeId).map((failure) => failure.potId));
  return pairs.filter(
    (pair) =>
      pair.plantSizeId === row.plantSizeId &&
      !pair.existingSellableVariantId &&
      !failed.has(pair.potId) &&
      blockedReason(pair) == null,
  ).length;
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exitCode = 1;
});
