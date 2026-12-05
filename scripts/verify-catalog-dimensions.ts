/**
 * Catalog pot diameter and plant-size height.
 * Refuses the production database. Creates and deletes its own rows.
 * Does not change offers, prices, or stock.
 *
 * Run: npx tsx scripts/verify-catalog-dimensions.ts
 */

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  formatCatalogDimensions,
  formatCm,
  parseAdminCentimetres,
  selectionCatalogDimensions,
} from "../lib/catalogDimensions.ts";
import { classifyPotNameDiameter } from "../lib/potDiameterFromName.ts";
import { t } from "../lib/messages.ts";

const root = process.cwd();

function read(rel: string): string {
  return readFileSync(join(root, rel), "utf8");
}

function visible(value: string | null): string | null {
  return value?.replace(/[\u2066\u2069]/g, "") ?? null;
}

function assertCopy(): void {
  assert.equal(
    visible(
      formatCatalogDimensions("en", { diameterCm: 18, heightMinCm: 40, heightMaxCm: 50 }),
    ),
    "Height 40–50 cm · Diameter 18 cm",
  );
  assert.equal(
    visible(
      formatCatalogDimensions("he", { diameterCm: 18, heightMinCm: 40, heightMaxCm: 50 }),
    ),
    `${t("he", "shop.dimensionHeight", { cm: "40–50" })} · ${t("he", "shop.dimensionDiameter", { cm: "18" })}`,
  );
  assert.equal(visible(formatCatalogDimensions("en", { diameterCm: 18 })), "Diameter 18 cm");
  assert.equal(
    visible(formatCatalogDimensions("en", { heightMinCm: 40, heightMaxCm: 50 })),
    "Height 40–50 cm",
  );
  assert.equal(visible(formatCatalogDimensions("en", { heightMinCm: 40, heightMaxCm: 40 })), "Height 40 cm");
  assert.equal(visible(formatCatalogDimensions("en", { heightMinCm: 40 })), "Height 40 cm");
  assert.equal(formatCatalogDimensions("en", {}), null);
  assert.equal(formatCatalogDimensions("en", { diameterCm: 0, heightMinCm: 0 }), null);
  assert.equal(formatCm(19), "19");
  assert.equal(formatCm(19.5), "19.5");
  assert.deepEqual(parseAdminCentimetres(""), { ok: true, value: null });
  assert.deepEqual(parseAdminCentimetres("18.5"), { ok: true, value: 18.5 });
  assert.equal(parseAdminCentimetres("0").ok, false);
  assert.equal(parseAdminCentimetres("-4").ok, false);
  assert.equal(parseAdminCentimetres("1.234").ok, false);

  assert.deepEqual(
    selectionCatalogDimensions({
      size: { heightMinCm: 40, heightMaxCm: 50 },
      variant: { potId: "pot-a", potDiameterCm: 18 },
    }),
    { heightMinCm: 40, heightMaxCm: 50, diameterCm: 18 },
  );
  assert.deepEqual(
    selectionCatalogDimensions({
      size: { heightMinCm: 40, heightMaxCm: 50 },
      variant: { potId: null, potDiameterCm: 18 },
    }),
    { heightMinCm: 40, heightMaxCm: 50, diameterCm: undefined },
  );
  assert.deepEqual(
    selectionCatalogDimensions({
      size: { heightMinCm: 30, heightMaxCm: 35 },
      variant: { potId: "pot-b", potDiameterCm: 22 },
    }),
    { heightMinCm: 30, heightMaxCm: 35, diameterCm: 22 },
  );
  assert.deepEqual(selectionCatalogDimensions({ size: null, variant: null }), {
    heightMinCm: undefined,
    heightMaxCm: undefined,
    diameterCm: undefined,
  });

  assert.deepEqual(classifyPotNameDiameter("Torino terracotta 19", "טורינו טרקוטה 19"), {
    status: "diameter",
    cm: 19,
  });
  assert.deepEqual(classifyPotNameDiameter("Capri graphite 20"), { status: "diameter", cm: 20 });
  assert.deepEqual(classifyPotNameDiameter("Kapelo graphite  22"), { status: "diameter", cm: 22 });
  assert.deepEqual(classifyPotNameDiameter("Torino terracotta 15"), { status: "diameter", cm: 15 });
  assert.deepEqual(classifyPotNameDiameter("Pot name 14"), { status: "diameter", cm: 14 });
  assert.deepEqual(classifyPotNameDiameter("Pot name 22"), { status: "diameter", cm: 22 });
  assert.deepEqual(classifyPotNameDiameter("בטון אפור בהיר קוטר 14"), { status: "diameter", cm: 14 });
  assert.equal(classifyPotNameDiameter("14-19").status, "ambiguous");
  assert.equal(classifyPotNameDiameter("Pot 18", "כד 20").status, "ambiguous");
  assert.equal(classifyPotNameDiameter("catalog-shop-verify-47a57c36 clay").status, "missing");
  assert.equal(classifyPotNameDiameter("occ-a-e8510af4 pot a").status, "missing");
  assert.equal(classifyPotNameDiameter("טרקוטה קלאסי בהיר").status, "missing");
  assert.equal(classifyPotNameDiameter("14cm").status, "missing");

  const migration = read("db/migrations/063_catalog_dimensions.sql");
  assert.match(migration, /height_min_cm numeric\(6, 2\)/);
  assert.match(migration, /height_max_cm numeric\(6, 2\)/);
  assert.match(migration, /plant_variants_height_range/);
  assert.match(migration, /height_min_cm <= height_max_cm/);
  assert.match(migration, /WHERE p\.diameter_cm IS NULL/);
  assert.match(migration, /AND pot\.diameter_cm IS NULL/);
  assert.doesNotMatch(migration, /SET name/);
  assert.doesNotMatch(migration, /height_min_cm =/);
  assert.doesNotMatch(migration, /consumer_price/);
  assert.doesNotMatch(migration, /UPDATE offers/);
  assert.doesNotMatch(migration, /UPDATE plant_variants/);
  assert.match(read("db/migrations/051_pot_catalog_attributes.sql"), /diameter_cm numeric\(6, 2\)/);

  const correction = read("db/migrations/064_pot_diameter_name_correction.sql");
  assert.match(correction, /UPDATE pots AS pot/);
  assert.match(correction, /IS DISTINCT FROM picked\.diameter_cm/);
  assert.doesNotMatch(correction, /SET name/);
  assert.doesNotMatch(correction, /WHERE p\.diameter_cm IS NULL/);

  const detailSource = read("components/shop/ShopPlantDetail.tsx");
  const cardSource = read("components/shop/ShopPlantCardActions.tsx");
  assert.match(detailSource, /selectionCatalogDimensions/);
  assert.match(cardSource, /selectionCatalogDimensions/);
  const detail = detailSource.slice(detailSource.indexOf("return ("));
  const card = cardSource.slice(cardSource.indexOf("return ("));
  assert.ok(detail.indexOf("<CatalogSizeOptions") < detail.indexOf("<CatalogDimensionLine"));
  assert.ok(detail.indexOf("<CatalogDimensionLine") < detail.indexOf("CatalogLaunchPrice"));
  assert.ok(card.indexOf("<CatalogSizeOptions") < card.indexOf("<CatalogDimensionLine"));
  assert.ok(card.indexOf("<CatalogDimensionLine") < card.indexOf("CatalogLaunchPrice"));
  assert.match(detail, /diameterCm=\{dimensionLine\.diameterCm\}/);
  assert.match(card, /diameterCm=\{dimensionLine\.diameterCm\}/);
  assert.match(read("components/admin/AdminPotsManager.tsx"), /admin\.pots\.diameter/);
  assert.match(read("components/admin/AdminPlantVariantsPanel.tsx"), /heightMinCm/);
  assert.match(read("components/admin/AdminPlantVariantsPanel.tsx"), /heightMaxCm/);
  assert.match(read("lib/catalogShop.ts"), /pot\.diameter_cm AS pot_diameter_cm/);
  assert.match(read("lib/catalogShop.ts"), /pv\.height_min_cm/);
  assert.doesNotMatch(read("lib/catalogShop.ts"), /nursery_pot_diameter_cm = /);
  assert.doesNotMatch(read("lib/catalogShop.ts"), /classifyPotNameDiameter/);
  assert.doesNotMatch(detailSource, /classifyPotNameDiameter/);
  assert.doesNotMatch(cardSource, /classifyPotNameDiameter/);

  console.log("verify-catalog-dimensions: copy and wiring ok");
}

function sameNumber(left: string | number | null, right: string | number | null): boolean {
  if (left == null && right == null) return true;
  if (left == null || right == null) return false;
  return Number(left) === Number(right);
}

async function main(): Promise<void> {
  assertCopy();

  await import("./stub-server-only.mjs");
  const { loadEnvLocal } = await import("./load-env-local.mjs");
  await loadEnvLocal();
  const dbHost = new URL(process.env.DATABASE_URL ?? "").hostname;
  if (!dbHost || dbHost.includes("twilight-truth")) {
    throw new Error("Refusing to verify catalog dimensions against production");
  }
  console.log(`verify-catalog-dimensions: database host ${dbHost}`);

  const { neon } = await import("@neondatabase/serverless");
  const { sql } = await import("../lib/db");
  const { parsePlantBody } = await import("../lib/plantValidation");
  const { createPlant, deletePlant } = await import("../lib/plantStorage");
  const {
    PlantVariantWriteError,
    createPlantSizeWithOpeningQuantity,
    deletePlantVariant,
    getPlantVariantById,
    updatePlantVariant,
  } = await import("../lib/plantVariantStorage");
  const { PotWriteError, createPot, deletePot, getPotById, updatePot } = await import(
    "../lib/potStorage"
  );
  const { readCatalogShopCards, readCatalogShopDetail } = await import("../lib/catalogShop");
  const { splitSqlStatements } = await import("./apply-sql-file.mjs");

  const heightCols = await sql`
    SELECT column_name, is_nullable, data_type
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'plant_variants'
      AND column_name IN ('height_min_cm', 'height_max_cm')
    ORDER BY column_name
  `;
  assert.equal((heightCols as unknown[]).length, 2);
  for (const column of heightCols as { is_nullable: string; data_type: string }[]) {
    assert.equal(column.is_nullable, "YES");
    assert.equal(column.data_type, "numeric");
  }

  const checks = await sql`
    SELECT conname
    FROM pg_constraint
    WHERE conname IN (
      'plant_variants_height_min_cm_positive',
      'plant_variants_height_max_cm_positive',
      'plant_variants_height_range',
      'pots_diameter_cm_positive'
    )
  `;
  assert.equal((checks as unknown[]).length, 4);

  const potsBefore = (await sql`
    SELECT id::text AS id, name, name_he, diameter_cm::text AS diameter_cm
    FROM pots
    ORDER BY name, id
  `) as { id: string; name: string; name_he: string | null; diameter_cm: string | null }[];

  const raw = neon(process.env.DATABASE_URL ?? "");
  const correctionSql = read("db/migrations/064_pot_diameter_name_correction.sql");
  const correctionUpdates = splitSqlStatements(correctionSql).filter((statement) =>
    /^UPDATE\b/i.test(statement),
  );
  assert.equal(correctionUpdates.length, 1);
  await raw.query(correctionUpdates[0] ?? "", []);

  const potsAfterCorrection = (await sql`
    SELECT id::text AS id, name, name_he, diameter_cm::text AS diameter_cm
    FROM pots
    ORDER BY name, id
  `) as { id: string; name: string; name_he: string | null; diameter_cm: string | null }[];
  assert.equal(potsAfterCorrection.length, potsBefore.length);
  for (let i = 0; i < potsBefore.length; i += 1) {
    assert.equal(potsAfterCorrection[i]?.id, potsBefore[i]?.id);
    assert.equal(potsAfterCorrection[i]?.name, potsBefore[i]?.name);
    assert.equal(potsAfterCorrection[i]?.name_he, potsBefore[i]?.name_he);
  }

  const migrationSql = read("db/migrations/063_catalog_dimensions.sql");
  const nullFillUpdates = splitSqlStatements(migrationSql).filter((statement) =>
    /^UPDATE\b/i.test(statement),
  );
  assert.equal(nullFillUpdates.length, 1);
  await raw.query(nullFillUpdates[0] ?? "", []);
  await raw.query(correctionUpdates[0] ?? "", []);

  const potsAfter = (await sql`
    SELECT id::text AS id, name, name_he, diameter_cm::text AS diameter_cm
    FROM pots
    ORDER BY name, id
  `) as { id: string; name: string; name_he: string | null; diameter_cm: string | null }[];
  assert.equal(potsAfter.length, potsAfterCorrection.length);
  for (let i = 0; i < potsAfterCorrection.length; i += 1) {
    assert.equal(potsAfter[i]?.id, potsAfterCorrection[i]?.id);
    assert.equal(potsAfter[i]?.name, potsAfterCorrection[i]?.name);
    assert.equal(potsAfter[i]?.name_he, potsAfterCorrection[i]?.name_he);
    assert.equal(potsAfter[i]?.diameter_cm, potsAfterCorrection[i]?.diameter_cm);
  }

  const filled: string[] = [];
  const missing: string[] = [];
  const ambiguous: string[] = [];
  const mismatched: string[] = [];
  const manualOnly: string[] = [];
  const requiredNameMatches: Record<string, number> = {
    "Capri graphite 20": 20,
    "Kapelo graphite  22": 22,
    "Torino terracotta 15": 15,
  };
  for (const pot of potsAfter) {
    const classified = classifyPotNameDiameter(pot.name, pot.name_he);
    const required = requiredNameMatches[pot.name];
    if (required != null) {
      assert.equal(
        Number(pot.diameter_cm),
        required,
        `${pot.name} must store diameter ${required} from its name`,
      );
    }
    if (pot.diameter_cm == null) {
      assert.notEqual(
        classified.status,
        "diameter",
        `${pot.name} still has no diameter even though the name is unambiguous`,
      );
      if (classified.status === "ambiguous") ambiguous.push(pot.name);
      else missing.push(pot.name);
      continue;
    }
    if (classified.status === "diameter") {
      if (sameNumber(pot.diameter_cm, classified.cm)) filled.push(`${pot.name} → ${classified.cm}`);
      else {
        mismatched.push(
          `${pot.name} has ${Number(pot.diameter_cm)} but name says ${classified.cm}`,
        );
      }
    } else if (classified.status === "ambiguous") {
      ambiguous.push(`${pot.name} kept ${Number(pot.diameter_cm)}`);
    } else {
      manualOnly.push(`${pot.name} kept ${Number(pot.diameter_cm)}`);
    }
  }
  assert.equal(
    mismatched.length,
    0,
    `unambiguous pot names must match stored diameter_cm:\n${mismatched.join("\n")}`,
  );

  const openHeights = await sql`
    SELECT count(*)::int AS n
    FROM plant_variants
    WHERE height_min_cm IS NOT NULL OR height_max_cm IS NOT NULL
  `;
  assert.equal((openHeights as { n: number }[])[0]?.n, 0, "plant heights must stay unset");

  const offersBefore = await sql`SELECT count(*)::int AS n FROM offers`;
  const offerCount = (offersBefore as { n: number }[])[0]?.n;

  const tag = `dim-${randomUUID().slice(0, 8)}`;
  let potId = "";
  let plantId = "";
  let variantId = "";
  let probed: { plantId: string; variantId: string; min: number | null; max: number | null } | null =
    null;

  try {
    const pot = await createPot({ name: `${tag} pot`, diameterCm: 19 });
    potId = pot.id;
    assert.equal(pot.diameterCm, 19);
    assert.equal(pot.name, `${tag} pot`);

    const resized = await updatePot({ potId, diameterCm: 22.5 });
    assert.equal(resized.diameterCm, 22.5);
    assert.equal(resized.name, `${tag} pot`);
    const priced = await updatePot({ potId, supplierPrice: 12 });
    assert.equal(priced.diameterCm, 22.5);
    assert.equal(priced.supplierPrice, 12);
    const clearedPot = await updatePot({ potId, diameterCm: null });
    assert.equal(clearedPot.diameterCm, undefined);
    assert.equal(clearedPot.supplierPrice, 12);

    await assert.rejects(
      () => updatePot({ potId, diameterCm: 0 }),
      (error: unknown) => error instanceof PotWriteError && error.code === "invalid_diameter",
    );
    await assert.rejects(
      () => updatePot({ potId, diameterCm: -3 }),
      (error: unknown) => error instanceof PotWriteError && error.code === "invalid_diameter",
    );
    await assert.rejects(
      () => updatePot({ potId, diameterCm: 1.234 }),
      (error: unknown) => error instanceof PotWriteError && error.code === "invalid_diameter",
    );
    assert.equal((await getPotById(potId))?.diameterCm, undefined);

    const restoredPot = await updatePot({ potId, diameterCm: 14 });
    assert.equal(restoredPot.diameterCm, 14);
    let zeroMessage = "";
    try {
      await sql`UPDATE pots SET diameter_cm = 0 WHERE id = ${potId}::uuid`;
    } catch (error) {
      zeroMessage = error instanceof Error ? error.message : String(error);
    }
    assert.match(zeroMessage, /pots_diameter_cm_positive/);
    assert.equal((await getPotById(potId))?.diameterCm, 14);

    const parsed = parsePlantBody(
      {
        id: randomUUID(),
        name: `${tag} plant`,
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
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;
    const plant = await createPlant(parsed.plant);
    plantId = plant.id;

    let rangeMessage = "";
    try {
      await sql`
        INSERT INTO plant_variants (plant_id, size_label, height_min_cm, height_max_cm)
        VALUES (${plantId}, 'S', 50, 40)
      `;
    } catch (error) {
      rangeMessage = error instanceof Error ? error.message : String(error);
    }
    assert.match(rangeMessage, /plant_variants_height_range/);
    const leftover = await sql`
      SELECT count(*)::int AS n FROM plant_variants WHERE plant_id = ${plantId}
    `;
    assert.equal((leftover as { n: number }[])[0]?.n, 0);

    const created = await createPlantSizeWithOpeningQuantity({
      plantId,
      sizeLabel: "M",
      quantity: 0,
      supplierPrice: 9,
      heightMinCm: 30,
      heightMaxCm: 40,
    });
    variantId = created.variant.id;
    assert.equal(created.quantity, 0);
    assert.equal(created.variant.supplierPrice, 9);
    assert.equal(created.variant.heightMinCm, 30);
    assert.equal(created.variant.heightMaxCm, 40);

    await assert.rejects(
      () => updatePlantVariant({ plantId, variantId, heightMinCm: 80, heightMaxCm: 20 }),
      (error: unknown) =>
        error instanceof PlantVariantWriteError && error.code === "invalid_height_range",
    );
    await assert.rejects(
      () => updatePlantVariant({ plantId, variantId, heightMinCm: -1 }),
      (error: unknown) => error instanceof PlantVariantWriteError && error.code === "invalid_height",
    );
    assert.equal((await getPlantVariantById(variantId))?.heightMinCm, 30);
    assert.equal((await getPlantVariantById(variantId))?.heightMaxCm, 40);
    assert.equal((await getPlantVariantById(variantId))?.supplierPrice, 9);

    const raised = await updatePlantVariant({ plantId, variantId, heightMaxCm: 55 });
    assert.equal(raised.heightMinCm, 30);
    assert.equal(raised.heightMaxCm, 55);
    const minCleared = await updatePlantVariant({ plantId, variantId, heightMinCm: null });
    assert.equal(minCleared.heightMinCm, undefined);
    assert.equal(minCleared.heightMaxCm, 55);
    const bothCleared = await updatePlantVariant({
      plantId,
      variantId,
      heightMinCm: null,
      heightMaxCm: null,
    });
    assert.equal(bothCleared.heightMinCm, undefined);
    assert.equal(bothCleared.heightMaxCm, undefined);
    assert.equal(bothCleared.supplierPrice, 9);

    const cards = await readCatalogShopCards();
    const potsById = new Map(potsAfter.map((pot) => [pot.id, pot.diameter_cm]));
    let shopDiameters = 0;
    for (const card of cards) {
      for (const size of card.sizes) {
        assert.equal(size.heightMinCm, undefined);
        assert.equal(size.heightMaxCm, undefined);
        for (const variant of size.variants) {
          if (!variant.potId) {
            assert.equal(variant.potDiameterCm, undefined);
            const noPotDims = selectionCatalogDimensions({ size, variant });
            assert.equal(noPotDims.diameterCm, undefined);
            continue;
          }
          const stored = potsById.get(variant.potId);
          if (stored == null) assert.equal(variant.potDiameterCm, undefined);
          else {
            assert.equal(variant.potDiameterCm, Number(stored));
            shopDiameters += 1;
          }
          const dims = selectionCatalogDimensions({ size, variant });
          assert.equal(dims.diameterCm, variant.potDiameterCm);
          assert.equal(dims.heightMinCm, size.heightMinCm);
          assert.equal(dims.heightMaxCm, size.heightMaxCm);
        }
      }
    }

    const multiPotSize = cards
      .flatMap((card) => card.sizes)
      .find(
        (size) => size.variants.filter((variant) => variant.potId != null && variant.potDiameterCm != null).length >= 2,
      );
    if (multiPotSize) {
      const potVariants = multiPotSize.variants.filter(
        (variant) => variant.potId != null && variant.potDiameterCm != null,
      );
      const first = selectionCatalogDimensions({ size: multiPotSize, variant: potVariants[0] });
      const second = selectionCatalogDimensions({ size: multiPotSize, variant: potVariants[1] });
      assert.equal(first.heightMinCm, second.heightMinCm);
      assert.equal(first.heightMaxCm, second.heightMaxCm);
      assert.equal(first.diameterCm, potVariants[0]?.potDiameterCm);
      assert.equal(second.diameterCm, potVariants[1]?.potDiameterCm);
      if (
        potVariants[0]?.potDiameterCm != null &&
        potVariants[1]?.potDiameterCm != null &&
        potVariants[0].potDiameterCm !== potVariants[1].potDiameterCm
      ) {
        assert.notEqual(first.diameterCm, second.diameterCm);
      }
    }

    const sample = cards
      .flatMap((card) => card.sizes.map((size) => ({ plantId: card.id, size })))
      .find((entry) => entry.size.sizeLabel === "S" || entry.size.sizeLabel === "M" || entry.size.sizeLabel === "L");
    if (sample) {
      const existing = await getPlantVariantById(sample.size.id);
      probed = {
        plantId: sample.plantId,
        variantId: sample.size.id,
        min: existing?.heightMinCm ?? null,
        max: existing?.heightMaxCm ?? null,
      };
      const pricedBefore = existing?.supplierPrice ?? null;
      await updatePlantVariant({
        plantId: sample.plantId,
        variantId: sample.size.id,
        heightMinCm: 40,
        heightMaxCm: 50,
      });
      const detail = await readCatalogShopDetail(sample.plantId);
      const shown = detail?.sizes.find((size) => size.id === sample.size.id);
      assert.equal(shown?.heightMinCm, 40);
      assert.equal(shown?.heightMaxCm, 50);
      assert.equal(
        visible(
          formatCatalogDimensions("en", {
            diameterCm: shown?.variants.find((variant) => variant.potId)?.potDiameterCm,
            heightMinCm: shown?.heightMinCm,
            heightMaxCm: shown?.heightMaxCm,
          }),
        )?.includes("Height 40–50 cm"),
        true,
      );
      await updatePlantVariant({
        plantId: sample.plantId,
        variantId: sample.size.id,
        heightMinCm: probed.min,
        heightMaxCm: probed.max,
      });
      const restoredVariant = await getPlantVariantById(sample.size.id);
      assert.equal(restoredVariant?.heightMinCm, probed.min ?? undefined);
      assert.equal(restoredVariant?.heightMaxCm, probed.max ?? undefined);
      assert.equal(restoredVariant?.supplierPrice ?? null, pricedBefore);
      const clearedDetail = await readCatalogShopDetail(sample.plantId);
      const clearedSize = clearedDetail?.sizes.find((size) => size.id === sample.size.id);
      assert.equal(clearedSize?.heightMinCm, probed.min ?? undefined);
      assert.equal(clearedSize?.heightMaxCm, probed.max ?? undefined);
      probed = null;
    }

    const offersAfter = await sql`SELECT count(*)::int AS n FROM offers`;
    assert.equal((offersAfter as { n: number }[])[0]?.n, offerCount);

    console.log("verify-catalog-dimensions: diameter review");
    console.log(`  name matches stored diameter (${filled.length})`);
    for (const line of filled) console.log(`    ${line}`);
    console.log(`  missing name number, left NULL (${missing.length})`);
    for (const line of missing) console.log(`    ${line}`);
    console.log(`  ambiguous name (${ambiguous.length})`);
    for (const line of ambiguous) console.log(`    ${line}`);
    console.log(`  stored diameter without a name number (${manualOnly.length})`);
    for (const line of manualOnly) console.log(`    ${line}`);
    console.log(`  shop variants showing a pot diameter: ${shopDiameters}`);
    console.log("verify-catalog-dimensions: admin persistence ok");
  } finally {
    if (probed) {
      await updatePlantVariant({
        plantId: probed.plantId,
        variantId: probed.variantId,
        heightMinCm: probed.min,
        heightMaxCm: probed.max,
      });
    }
    if (variantId && plantId) {
      await deletePlantVariant({ plantId, variantId });
    }
    if (plantId) await deletePlant(plantId);
    if (potId) await deletePot(potId);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
