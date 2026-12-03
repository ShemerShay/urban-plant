/**
 * Plant catalog backed by Neon Postgres (`plants` table).
 */

import { revalidateCatalogShopCache } from "@/lib/catalogShopCache";
import { sql } from "@/lib/db";
import { inventoryTypeOrDefault, type InventoryType } from "@/lib/inventoryType";
import { PLANTS_CATALOG_SEED } from "@/lib/plantsCatalogSeed";
import { toIsoString } from "@/lib/storageUtils";
import type { LightLevel, PlantProduct } from "@/lib/types";

export type PlantRow = {
  id: string;
  name: string;
  name_he: string | null;
  family: string | null;
  subtitle: string | null;
  subtitle_he: string | null;
  description: string | null;
  description_he: string | null;
  currency: string;
  images: unknown;
  labels: unknown;
  light: string | null;
  water: string | null;
  water_he: string | null;
  supplier_name: string | null;
  location: string | null;
  pet_friendly: boolean | null;
  care_instructions: unknown;
  created_at: string | Date | null;
  inventory_type?: string | null;
  catalog_published?: boolean | null;
};

export class CatalogPublishError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CatalogPublishError";
  }
}

function catalogPublishedForWrite(plant: PlantProduct): boolean {
  const inventoryType = inventoryTypeOrDefault(plant.inventoryType);
  if (inventoryType === "flowers") {
    if (plant.catalogPublished === true) {
      throw new CatalogPublishError("Flowers cannot be published to Catalog");
    }
    return false;
  }
  return plant.catalogPublished === true;
}

function parseJsonStringArray(value: unknown): string[] | undefined {
  if (value == null) return undefined;
  if (!Array.isArray(value)) return undefined;
  const items = value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean);
  return items.length > 0 ? items : undefined;
}

function jsonArrayOrNull(value: string[] | undefined): string | null {
  return value && value.length > 0 ? JSON.stringify(value) : null;
}

function optionalTrimmed(value: string | null | undefined): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed || undefined;
}

export function mapPlantRow(row: PlantRow): PlantProduct {
  const createdAt = toIsoString(row.created_at);
  const family = optionalTrimmed(row.family);
  const supplierName = optionalTrimmed(row.supplier_name);
  const nameHe = optionalTrimmed(row.name_he);
  const subtitleHe = optionalTrimmed(row.subtitle_he);
  const descriptionHe = optionalTrimmed(row.description_he);
  const waterHe = optionalTrimmed(row.water_he);

  const subtitle = optionalTrimmed(row.subtitle);
  const description = optionalTrimmed(row.description);
  const water = optionalTrimmed(row.water);
  const location = optionalTrimmed(row.location);
  const images = parseJsonStringArray(row.images);
  const labels = parseJsonStringArray(row.labels);
  const careInstructions = parseJsonStringArray(row.care_instructions);
  const lightRaw = optionalTrimmed(row.light);
  const light =
    lightRaw === "Low light" ||
    lightRaw === "Medium light" ||
    lightRaw === "Bright indirect light" ||
    lightRaw === "Direct sun"
      ? (lightRaw as LightLevel)
      : undefined;
  return {
    id: row.id,
    name: row.name,
    currency: row.currency as PlantProduct["currency"],
    ...(subtitle ? { subtitle } : {}),
    ...(description ? { description } : {}),
    ...(images ? { images } : {}),
    ...(labels ? { labels } : {}),
    ...(light ? { light } : {}),
    ...(water ? { water } : {}),
    ...(location ? { location } : {}),
    ...(row.pet_friendly === true || row.pet_friendly === false
      ? { petFriendly: row.pet_friendly }
      : {}),
    ...(careInstructions ? { careInstructions } : {}),
    ...(nameHe ? { nameHe } : {}),
    ...(family ? { family } : {}),
    ...(subtitleHe ? { subtitleHe } : {}),
    ...(descriptionHe ? { descriptionHe } : {}),
    ...(waterHe ? { waterHe } : {}),
    ...(supplierName ? { supplierName } : {}),
    ...(createdAt ? { createdAt } : {}),
    inventoryType: inventoryTypeOrDefault(row.inventory_type),
    catalogPublished: row.catalog_published === true,
  };
}

function seedPlants(): PlantProduct[] {
  return PLANTS_CATALOG_SEED.map((plant) => ({
    ...plant,
    inventoryType: plant.inventoryType ?? "plants",
    catalogPublished: plant.catalogPublished === true,
  }));
}

export async function readPlants(filter?: {
  inventoryType?: InventoryType;
}): Promise<PlantProduct[]> {
  // In-stock (any size quantity > 0) first; preserve name order within each group.
  const rows = filter?.inventoryType
    ? await sql`
        SELECT
          id, name, name_he, family, subtitle, subtitle_he, description, description_he,
          currency, images, labels, light, water, water_he,
          supplier_name, location, pet_friendly,
          care_instructions, created_at, inventory_type, catalog_published
        FROM plants
        WHERE inventory_type = ${filter.inventoryType}
          AND admin_hidden = false
        ORDER BY
          EXISTS (
            SELECT 1
            FROM plant_variants pv
            INNER JOIN inventory i ON i.variant_id = pv.id
            WHERE pv.plant_id = plants.id
              AND i.quantity > 0
          ) DESC,
          name ASC
      `
    : await sql`
        SELECT
          id, name, name_he, family, subtitle, subtitle_he, description, description_he,
          currency, images, labels, light, water, water_he,
          supplier_name, location, pet_friendly,
          care_instructions, created_at, inventory_type, catalog_published
        FROM plants
        WHERE admin_hidden = false
        ORDER BY
          EXISTS (
            SELECT 1
            FROM plant_variants pv
            INNER JOIN inventory i ON i.variant_id = pv.id
            WHERE pv.plant_id = plants.id
              AND i.quantity > 0
          ) DESC,
          name ASC
      `;
  const plants = (rows as PlantRow[]).map(mapPlantRow);
  if (plants.length > 0) return plants;

  const total = await sql`SELECT COUNT(*)::int AS n FROM plants`;
  const n = Number((total as { n: number }[])[0]?.n ?? 0);
  if (n > 0) return [];
  if (filter?.inventoryType === "flowers") return [];
  return seedPlants();
}

export async function getPlantByIdAsync(id: string): Promise<PlantProduct | undefined> {
  const trimmed = id.trim();
  if (!trimmed) return undefined;
  const rows = await sql`
    SELECT
      id, name, name_he, family, subtitle, subtitle_he, description, description_he,
      currency, images, labels, light, water, water_he,
      supplier_name, location, pet_friendly,
      care_instructions, created_at, inventory_type, catalog_published
    FROM plants
    WHERE id = ${trimmed}
      AND admin_hidden = false
    LIMIT 1
  `;
  const row = (rows as PlantRow[])[0];
  if (row) return mapPlantRow(row);
  return (await readPlants()).find((plant) => plant.id === trimmed);
}

export async function createPlant(plant: PlantProduct): Promise<PlantProduct> {
  const existing = await getPlantByIdAsync(plant.id);
  if (existing) {
    throw new Error("A plant with this id already exists");
  }

  const imagesJson = jsonArrayOrNull(plant.images);
  const labelsJson = jsonArrayOrNull(plant.labels);
  const careJson = jsonArrayOrNull(plant.careInstructions);
  const catalogPublished = catalogPublishedForWrite(plant);

  const rows = await sql`
    INSERT INTO plants (
      id, name, name_he, family, subtitle, subtitle_he, description, description_he,
      currency, images, labels, light, water, water_he,
      supplier_name, location, pet_friendly,
      care_instructions, created_at, inventory_type, catalog_published
    )
    VALUES (
      ${plant.id},
      ${plant.name},
      ${plant.nameHe ?? null},
      ${plant.family ?? null},
      ${plant.subtitle ?? null},
      ${plant.subtitleHe ?? null},
      ${plant.description ?? null},
      ${plant.descriptionHe ?? null},
      ${plant.currency},
      ${imagesJson}::jsonb,
      ${labelsJson}::jsonb,
      ${plant.light ?? null},
      ${plant.water ?? null},
      ${plant.waterHe ?? null},
      ${plant.supplierName ?? null},
      ${plant.location ?? null},
      ${plant.petFriendly ?? null},
      ${careJson}::jsonb,
      ${plant.createdAt ?? new Date().toISOString()}::timestamptz,
      ${inventoryTypeOrDefault(plant.inventoryType)},
      ${catalogPublished}
    )
    RETURNING
      id, name, name_he, family, subtitle, subtitle_he, description, description_he,
      currency, images, labels, light, water, water_he,
      supplier_name, location, pet_friendly,
      care_instructions, created_at, inventory_type, catalog_published
  `;
  const row = (rows as PlantRow[])[0];
  if (!row) throw new Error("Could not create plant");
  await revalidateCatalogShopCache();
  return mapPlantRow(row);
}

export async function updatePlant(
  id: string,
  plant: PlantProduct,
): Promise<PlantProduct | null> {
  const trimmed = id.trim();
  if (!trimmed) return null;
  if (plant.id !== trimmed) {
    throw new Error("Plant id cannot be changed");
  }

  const imagesJson = jsonArrayOrNull(plant.images);
  const labelsJson = jsonArrayOrNull(plant.labels);
  const careJson = jsonArrayOrNull(plant.careInstructions);
  const catalogPublished = catalogPublishedForWrite(plant);

  const rows = await sql`
    UPDATE plants
    SET
      name = ${plant.name},
      name_he = ${plant.nameHe ?? null},
      family = ${plant.family ?? null},
      subtitle = ${plant.subtitle ?? null},
      subtitle_he = ${plant.subtitleHe ?? null},
      description = ${plant.description ?? null},
      description_he = ${plant.descriptionHe ?? null},
      currency = ${plant.currency},
      images = ${imagesJson}::jsonb,
      labels = ${labelsJson}::jsonb,
      light = ${plant.light ?? null},
      water = ${plant.water ?? null},
      water_he = ${plant.waterHe ?? null},
      supplier_name = ${plant.supplierName ?? null},
      location = ${plant.location ?? null},
      pet_friendly = ${plant.petFriendly ?? null},
      care_instructions = ${careJson}::jsonb,
      catalog_published = ${catalogPublished}
    WHERE id = ${trimmed}
    RETURNING
      id, name, name_he, family, subtitle, subtitle_he, description, description_he,
      currency, images, labels, light, water, water_he,
      supplier_name, location, pet_friendly,
      care_instructions, created_at, inventory_type, catalog_published
  `;
  const row = (rows as PlantRow[])[0];
  if (!row) return null;
  await revalidateCatalogShopCache();
  return mapPlantRow(row);
}

export const PLANT_ACTIVE_OFFER =
  "This plant has an active offer and cannot be removed";
export const PLANT_ASSIGNED_TO_POS =
  "This plant is assigned to a POS and cannot be removed";
export const PLANT_UNFINISHED_PAYMENT =
  "This plant has an unfinished payment and cannot be removed";
export const PLANT_OPEN_PLACEMENT =
  "This plant has an open placement and cannot be removed";
export const PLANT_ACTIVE_HOLD =
  "This plant has an active catalog hold and cannot be removed";

export class PlantRemovalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PlantRemovalError";
  }
}

export async function deletePlant(id: string): Promise<boolean> {
  const trimmed = id.trim();
  if (!trimmed) return false;
  const rows = await sql`
    SELECT remove_plant_from_admin(${trimmed}) AS result
  `;
  const raw = (rows as { result: unknown }[])[0]?.result;
  const result =
    typeof raw === "string"
      ? (JSON.parse(raw) as { action?: string })
      : (raw as { action?: string } | null);
  const action = result?.action;
  if (!action || action === "missing") return false;
  if (action === "active_offer") throw new PlantRemovalError(PLANT_ACTIVE_OFFER);
  if (action === "pos") throw new PlantRemovalError(PLANT_ASSIGNED_TO_POS);
  if (action === "payment") throw new PlantRemovalError(PLANT_UNFINISHED_PAYMENT);
  if (action === "placement") throw new PlantRemovalError(PLANT_OPEN_PLACEMENT);
  if (action === "hold") throw new PlantRemovalError(PLANT_ACTIVE_HOLD);
  await revalidateCatalogShopCache();
  return true;
}
