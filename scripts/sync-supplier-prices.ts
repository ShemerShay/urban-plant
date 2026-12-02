/**
 * Synchronize plant size supplier prices from the supplier-price table.
 *
 * Updates plant_variants.supplier_price only. Does not create/rename/delete
 * plants, change sizes, offers, inventory, POS, images, or retail prices.
 * Prices are written as VAT-inclusive ILS values from the table (no VAT math).
 *
 * Idempotent. Default is a dry run.
 *
 *   npx tsx scripts/sync-supplier-prices.ts
 *   npx tsx scripts/sync-supplier-prices.ts --apply
 *
 * Development verification plants are skipped. Production writes are refused
 * unless --confirm-production is also passed.
 *
 * Monstera Monkey special rule:
 *   keep 25.96 or 29.50; otherwise set 29.50.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const PRODUCTION_HOST_MARK = "twilight-truth";
const MONKEY_KEEP = new Set([25.96, 29.5]);
const MONKEY_FALLBACK = 29.5;

type Sql = (
  strings: TemplateStringsArray,
  ...values: unknown[]
) => Promise<unknown[]>;

type CatalogRow = {
  plant_id: string;
  plant_name: string;
  name_he: string | null;
  inventory_type: string | null;
  admin_hidden: boolean;
  variant_id: string;
  size_label: string;
  supplier_price: string | number | null;
};

type OfferStampRow = {
  offer_id: string;
  consumer_price: string | number;
  product_id: string;
  sellable_variant_id: string | null;
  status: string;
  admin_hidden: boolean;
};

type MatchKind = "table" | "monkey-rule" | "explicit-map";

type PlannedMatch = {
  supplierLabel: string;
  plantId: string;
  plantName: string;
  nameHe: string | null;
  variantId: string;
  sizeLabel: string;
  previous: number | null;
  expected: number;
  kind: MatchKind;
  action: "update" | "unchanged" | "preserve-monkey";
};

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

function normalizeText(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFKC")
    .replace(/[״"“”„׳']/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function parseMoney(value: string | number | null | undefined): number | null {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

function moneyEqual(a: number | null, b: number | null): boolean {
  if (a == null || b == null) return a === b;
  return Math.round(a * 100) === Math.round(b * 100);
}

function findUnique(
  rows: CatalogRow[],
  predicate: (row: CatalogRow) => boolean,
  label: string,
): CatalogRow {
  const hits = rows.filter(predicate);
  if (hits.length !== 1) {
    throw new Error(
      `Expected exactly one catalog row for ${label}, found ${hits.length}`,
    );
  }
  return hits[0]!;
}

function planMatch(
  row: CatalogRow,
  supplierLabel: string,
  expected: number,
  kind: MatchKind,
): PlannedMatch {
  const previous = parseMoney(row.supplier_price);
  let action: PlannedMatch["action"] = moneyEqual(previous, expected)
    ? "unchanged"
    : "update";
  let nextExpected = expected;

  if (kind === "monkey-rule") {
    if (previous != null && MONKEY_KEEP.has(previous)) {
      action = "preserve-monkey";
      nextExpected = previous;
    } else {
      action = moneyEqual(previous, MONKEY_FALLBACK) ? "unchanged" : "update";
      nextExpected = MONKEY_FALLBACK;
    }
  }

  return {
    supplierLabel,
    plantId: row.plant_id,
    plantName: row.plant_name,
    nameHe: row.name_he,
    variantId: row.variant_id,
    sizeLabel: row.size_label,
    previous,
    expected: nextExpected,
    kind,
    action,
  };
}

function buildPlan(rows: CatalogRow[]): {
  matched: PlannedMatch[];
  unmatched: { supplierLabel: string; expected: number; reason: string }[];
  excludedCatalog: CatalogRow[];
} {
  const he = (row: CatalogRow) => normalizeText(row.name_he);
  const en = (row: CatalogRow) => normalizeText(row.plant_name);
  const size = (row: CatalogRow, label: string) =>
    normalizeText(row.size_label) === normalizeText(label);

  const matched: PlannedMatch[] = [];
  const usedVariantIds = new Set<string>();

  const push = (item: PlannedMatch) => {
    if (usedVariantIds.has(item.variantId)) {
      throw new Error(
        `Variant ${item.variantId} matched more than once (${item.supplierLabel})`,
      );
    }
    usedVariantIds.add(item.variantId);
    matched.push(item);
  };

  push(
    planMatch(
      findUnique(
        rows,
        (r) => he(r).includes("סקנדנס מגוון") && size(r, "S"),
        "סקנדנס מגוון / S",
      ),
      "סקנדנס מגוון קע.20",
      35.4,
      "table",
    ),
  );
  push(
    planMatch(
      findUnique(
        rows,
        (r) => he(r).includes("אלוקסיה ריידר") && size(r, "S"),
        "אלוקסיה ריידר / S",
      ),
      'אלוקסיה "ריידר" עצ.12',
      16.52,
      "table",
    ),
  );
  push(
    planMatch(
      findUnique(
        rows,
        (r) => he(r).includes("אלוקסיה ריגל שילד") && size(r, "M"),
        "אלוקסיה ריגל שילד / M",
      ),
      "אלוקסיה ריגל שילד עצ.15",
      35.4,
      "table",
    ),
  );
  push(
    planMatch(
      findUnique(
        rows,
        (r) =>
          (he(r).includes("במבינו") || en(r).includes("bambino")) && size(r, "S"),
        "Ficus Bambino / S",
      ),
      'פיקוס כינורי "במבינו" עצ.12',
      17.7,
      "explicit-map",
    ),
  );
  push(
    planMatch(
      findUnique(
        rows,
        (r) => he(r).includes("בגוניה מנוקדת") && size(r, "M"),
        "בגוניה מנוקדת / M",
      ),
      'בגוניה מנוקדת "מקולטה" קע.20',
      33.04,
      "table",
    ),
  );
  push(
    planMatch(
      findUnique(
        rows,
        (r) => he(r).includes("ריפסליס פרדוקסה מינור") && size(r, "M"),
        "ריפסליס פרדוקסה מינור / M",
      ),
      "ריפסליס פרדוקסה מינור קע.20",
      41.3,
      "table",
    ),
  );
  push(
    planMatch(
      findUnique(
        rows,
        (r) => he(r).includes("בגוניה עלה אדום") && size(r, "M"),
        "בגוניה עלה אדום / M",
      ),
      "בגוניה עלה אדום עצ.18",
      21.24,
      "table",
    ),
  );
  push(
    planMatch(
      findUnique(
        rows,
        (r) =>
          he(r).includes("סנסיווריה") &&
          he(r).includes("ננסית") &&
          size(r, "M"),
        "סנסיווריה ננסית / M",
      ),
      "סנסיווריה פס צהוב ננסית עצ.18",
      47.2,
      "table",
    ),
  );
  push(
    planMatch(
      findUnique(
        rows,
        (r) =>
          (he(r).includes("אריקה") || en(r).includes("areca")) && size(r, "M"),
        "אריקה / M",
      ),
      "אריקה עצ.17",
      29.5,
      "table",
    ),
  );
  push(
    planMatch(
      findUnique(
        rows,
        (r) =>
          (he(r).includes("סינגוניום אלבו") || en(r).includes("syngonium albo")) &&
          size(r, "S"),
        "סינגוניום אלבו / S",
      ),
      'סינגוניום "אלבו" עצ.12',
      41.3,
      "table",
    ),
  );
  push(
    planMatch(
      findUnique(
        rows,
        (r) => he(r).includes("סינגוניום פיקסי") && size(r, "S"),
        "סינגוניום פיקסי / S",
      ),
      "סינגוניום פיקסי עצ.12",
      17.7,
      "table",
    ),
  );
  push(
    planMatch(
      findUnique(
        rows,
        (r) => he(r).includes("דיפנבכיה קמילה קומפקטה") && size(r, "S"),
        "דיפנבכיה קמילה קומפקטה / S",
      ),
      "דיפנבכיה קמילה קומפקטה עצ.12",
      17.7,
      "table",
    ),
  );
  push(
    planMatch(
      findUnique(
        rows,
        (r) =>
          (he(r).includes("גרין וונדר") || en(r).includes("green wonder")) &&
          size(r, "L"),
        "פילדנדרום גרין וונדר / L",
      ),
      'פילדנדרום "גרין וונדר" עצ.25',
      70.8,
      "table",
    ),
  );
  push(
    planMatch(
      findUnique(
        rows,
        (r) =>
          (he(r).includes("הפי ליף") || en(r).includes("happy leaf")) &&
          size(r, "M"),
        "פוטוס הפי ליף / M",
      ),
      'פוטוס "הפי ליף" עצ.15',
      29.5,
      "table",
    ),
  );
  push(
    planMatch(
      findUnique(
        rows,
        (r) => he(r) === "ריפסליס פרדוקסה" && size(r, "M"),
        "ריפסליס פרדוקסה / M",
      ),
      'ריפסליס "פרדוקסה" קע.20',
      47.2,
      "table",
    ),
  );
  push(
    planMatch(
      findUnique(
        rows,
        (r) =>
          he(r) === "מונסטרה דליסיוסה" &&
          en(r) === "monstera deliciosa" &&
          size(r, "S"),
        "מונסטרה דליסיוסה / S",
      ),
      "מונסטרה זוגות עצ.18",
      44.84,
      "explicit-map",
    ),
  );
  push(
    planMatch(
      findUnique(
        rows,
        (r) =>
          (he(r).includes("פוטוס מוזהב") || en(r).includes("golden pothos")) &&
          size(r, "M"),
        "פוטוס מוזהב / M",
      ),
      "פוטוס קע.20",
      33.04,
      "table",
    ),
  );
  push(
    planMatch(
      findUnique(
        rows,
        (r) => he(r) === "פיקוס כינורי" && size(r, "L"),
        "פיקוס כינורי / L",
      ),
      "פיקוס כינורי דלי 15 ליטר",
      118,
      "table",
    ),
  );
  push(
    planMatch(
      findUnique(
        rows,
        (r) => he(r) === "פיקוס כינורי" && size(r, "M"),
        "פיקוס כינורי / M",
      ),
      "פיקוס כינורי עצ.25",
      47.2,
      "table",
    ),
  );
  push(
    planMatch(
      findUnique(
        rows,
        (r) => he(r).includes("פיקטוס") && size(r, "S"),
        "פיקטוס / S",
      ),
      "פיקטוס עצ.15",
      29.5,
      "table",
    ),
  );
  push(
    planMatch(
      findUnique(
        rows,
        (r) => he(r).includes("שעוונית זוחלת") && size(r, "S"),
        "שעוונית זוחלת / S",
      ),
      "שעוונית זוחלת קע.15",
      41.3,
      "table",
    ),
  );
  push(
    planMatch(
      findUnique(
        rows,
        (r) => he(r).includes("פיקוס גרין איילנד") && size(r, "L"),
        "פיקוס גרין איילנד / L",
      ),
      'פיקוס גרין איילנד על גזע (35 ס"מ) בדלי',
      41.3,
      "table",
    ),
  );
  push(
    planMatch(
      findUnique(
        rows,
        (r) =>
          (he(r) === "חלבלוב" || en(r).includes("african milk tree")) &&
          size(r, "S"),
        "חלבלוב טריגונה / S",
      ),
      "חלבלוב טריגונה עצ.12",
      27.14,
      "table",
    ),
  );
  push(
    planMatch(
      findUnique(
        rows,
        (r) =>
          (he(r) === "נולינה" || en(r).includes("ponytail")) && size(r, "M"),
        "נולינה / M",
      ),
      "נולינה שלישיה בדלי",
      53.1,
      "table",
    ),
  );
  push(
    planMatch(
      findUnique(
        rows,
        (r) => he(r).includes("אשיננטוס מונה ליזה") && size(r, "M"),
        "אשיננטוס מונה ליזה / M",
      ),
      "אשיננטוס מונה ליזה קע.20",
      29.5,
      "table",
    ),
  );
  push(
    planMatch(
      findUnique(
        rows,
        (r) =>
          (he(r).includes("אספרגוס") || en(r).includes("sprengeri")) &&
          size(r, "M"),
        "אספרגוס ספרינגרי / M",
      ),
      "אספרגוס ספרינגרי בדלי",
      38.94,
      "table",
    ),
  );
  push(
    planMatch(
      findUnique(
        rows,
        (r) =>
          (he(r) === "דרצנה" || en(r).includes("dracaena marginata")) &&
          size(r, "M"),
        "דרצנה / M",
      ),
      "דרצנה מיקס גזע מפוצל עצ.17",
      35.4,
      "table",
    ),
  );
  push(
    planMatch(
      findUnique(
        rows,
        (r) => he(r).includes("מונסטרה מינימה") && size(r, "S"),
        "מונסטרה מינימה / S",
      ),
      "מונסטרה מינימה עצ.12",
      29.5,
      "table",
    ),
  );
  push(
    planMatch(
      findUnique(
        rows,
        (r) =>
          (he(r).includes("מאנקי") ||
            he(r).includes("מנקי") ||
            en(r).includes("monkey monstera") ||
            en(r).includes("monstera monkey")) &&
          size(r, "S"),
        "מונסטרה מנקי / S",
      ),
      'מונסטרה מנקי / מונסטרה "מנקי" עצ.12',
      MONKEY_FALLBACK,
      "monkey-rule",
    ),
  );

  const unmatched = [
    {
      supplierLabel: 'חלבלוב "פוליאקנטה" עצ.18',
      expected: 41.3,
      reason:
        "No Euphorbia polyacantha / חלבלוב פוליאקנטה plant exists. The only milk-tree plant is African Milk Tree (חלבלוב), mapped to חלבלוב טריגונה.",
    },
    {
      supplierLabel: "מונסטרה נאה עצ.12",
      expected: 23.6,
      reason:
        "Ambiguous: catalog has Mini Monstera (מונסטרה מינימה, already mapped) and Small Monstera Deliciosa (מונסטרה דליסיוסה קטנה). No plant named מונסטרה נאה.",
    },
    {
      supplierLabel: 'אוכמניה "בילוקסי" בדלי',
      expected: 62.54,
      reason: "No Aechmea Biloxi / אוכמניה plant in the catalog.",
    },
    {
      supplierLabel: "לימון יוריקה 25 ליטר",
      expected: 94.4,
      reason: "No lemon / לימון plant in the catalog.",
    },
    {
      supplierLabel: "מרווה אינדיגו בדלי",
      expected: 35.4,
      reason: "No sage / מרווה plant in the catalog.",
    },
    {
      supplierLabel: "יסמין אזורי בדלי",
      expected: 44.84,
      reason: "No jasmine / יסמין plant in the catalog.",
    },
    {
      supplierLabel: "אפיפרימנום אפור עצ.15",
      expected: 31.86,
      reason:
        "Ambiguous vs Silver Pothos (פוטוס כחול) and Pictus (פיקטוס, already mapped). Names do not confidently match.",
    },
  ];

  const excludedCatalog = rows.filter((row) => !usedVariantIds.has(row.variant_id));
  return { matched, unmatched, excludedCatalog };
}

function offerStamp(rows: OfferStampRow[]): string {
  return rows
    .map(
      (row) =>
        `${row.offer_id}|${row.product_id}|${row.sellable_variant_id ?? ""}|${Number(row.consumer_price).toFixed(2)}|${row.status}|${row.admin_hidden}`,
    )
    .sort()
    .join("\n");
}

async function main(): Promise<void> {
  const apply = process.argv.includes("--apply");
  const confirmProduction = process.argv.includes("--confirm-production");

  await import("./stub-server-only.mjs");
  const { loadEnvLocal } = await import("./load-env-local.mjs");
  await loadEnvLocal();

  const host = new URL(process.env.DATABASE_URL ?? "").hostname;
  if (!host) throw new Error("DATABASE_URL has no host");
  if (apply && host.includes(PRODUCTION_HOST_MARK) && !confirmProduction) {
    throw new Error(
      "Refusing to write supplier prices on production without --confirm-production",
    );
  }

  const { sql } = (await import("../lib/db")) as { sql: Sql };
  const { updatePlantVariant } = await import("../lib/plantVariantStorage");

  console.log(`sync-supplier-prices: ${apply ? "apply" : "dry run"} on ${host}`);

  const catalog = (
    (await sql`
      SELECT
        p.id AS plant_id,
        p.name AS plant_name,
        p.name_he,
        p.inventory_type,
        p.admin_hidden,
        pv.id::text AS variant_id,
        btrim(pv.size_label) AS size_label,
        pv.supplier_price
      FROM plant_variants pv
      INNER JOIN plants p ON p.id = pv.plant_id
      WHERE COALESCE(p.inventory_type, 'plants') <> 'flowers'
      ORDER BY COALESCE(p.name_he, p.name), pv.size_label
    `) as CatalogRow[]
  ).filter((row) => !isVerificationPlant(row.plant_name));

  const offerRows = (await sql`
    SELECT
      o.id::text AS offer_id,
      o.consumer_price,
      o.product_id,
      o.sellable_variant_id::text AS sellable_variant_id,
      o.status,
      o.admin_hidden
    FROM offers o
    ORDER BY o.id
  `) as OfferStampRow[];
  const offerStampBefore = offerStamp(offerRows);

  const plantStampBefore = catalog
    .map(
      (row) =>
        `${row.variant_id}|${row.plant_id}|${row.size_label}|${row.plant_name}|${row.name_he ?? ""}|${parseMoney(row.supplier_price)}`,
    )
    .sort()
    .join("\n");

  const { matched, unmatched, excludedCatalog } = buildPlan(catalog);
  const toUpdate = matched.filter((item) => item.action === "update");
  const unchanged = matched.filter((item) => item.action === "unchanged");
  const preservedMonkey = matched.filter((item) => item.action === "preserve-monkey");

  if (apply) {
    for (const item of toUpdate) {
      await updatePlantVariant({
        plantId: item.plantId,
        variantId: item.variantId,
        supplierPrice: item.expected,
      });
    }
  }

  const afterCatalog = (
    (await sql`
      SELECT
        p.id AS plant_id,
        p.name AS plant_name,
        p.name_he,
        p.inventory_type,
        p.admin_hidden,
        pv.id::text AS variant_id,
        btrim(pv.size_label) AS size_label,
        pv.supplier_price
      FROM plant_variants pv
      INNER JOIN plants p ON p.id = pv.plant_id
      WHERE COALESCE(p.inventory_type, 'plants') <> 'flowers'
      ORDER BY COALESCE(p.name_he, p.name), pv.size_label
    `) as CatalogRow[]
  ).filter((row) => !isVerificationPlant(row.plant_name));

  const offerRowsAfter = (await sql`
    SELECT
      o.id::text AS offer_id,
      o.consumer_price,
      o.product_id,
      o.sellable_variant_id::text AS sellable_variant_id,
      o.status,
      o.admin_hidden
    FROM offers o
    ORDER BY o.id
  `) as OfferStampRow[];
  const offerStampAfter = offerStamp(offerRowsAfter);
  const byVariant = new Map(afterCatalog.map((row) => [row.variant_id, row]));

  const verification = matched.map((item) => {
    const row = byVariant.get(item.variantId);
    const actual = parseMoney(row?.supplier_price ?? null);
    const ok = apply
      ? moneyEqual(actual, item.expected)
      : item.action === "update"
        ? !moneyEqual(item.previous, item.expected)
        : moneyEqual(actual, item.expected);
    return { ...item, actualAfter: actual, verified: ok };
  });

  const excludedAfter = excludedCatalog.map((row) => {
    const after = byVariant.get(row.variant_id);
    const beforePrice = parseMoney(row.supplier_price);
    const afterPrice = parseMoney(after?.supplier_price ?? null);
    return {
      plantName: row.plant_name,
      nameHe: row.name_he,
      sizeLabel: row.size_label,
      variantId: row.variant_id,
      before: beforePrice,
      after: afterPrice,
      preserved: moneyEqual(beforePrice, afterPrice),
    };
  });

  const plantIdentityFieldsUnchanged = afterCatalog.every((row) => {
    const before = catalog.find((c) => c.variant_id === row.variant_id);
    if (!before) return false;
    return (
      before.plant_id === row.plant_id &&
      before.plant_name === row.plant_name &&
      before.name_he === row.name_he &&
      before.size_label === row.size_label
    );
  });

  const report = {
    host,
    mode: apply ? "apply" : "dry-run",
    generatedAt: new Date().toISOString(),
    supplierTableEntries: 37,
    matchedVariants: matched.length,
    updated: toUpdate.length,
    alreadyCorrect: unchanged.length,
    monkeyPreserved: preservedMonkey.length,
    unmatchedEntries: unmatched.length,
    retailOffersUnchanged: offerStampBefore === offerStampAfter,
    plantIdentityFieldsUnchanged,
    updatedPlants: verification.filter((item) => item.action === "update"),
    unchangedPlants: verification.filter((item) => item.action === "unchanged"),
    monsteraMonkey: verification.find((item) => item.kind === "monkey-rule") ?? null,
    excludedFromTable: excludedAfter,
    unmatched,
    verificationFailures: verification.filter((item) => !item.verified),
    excludedPreservationFailures: excludedAfter.filter((item) => !item.preserved),
  };

  const outDir = join(process.cwd(), "scripts", ".local-reports");
  mkdirSync(outDir, { recursive: true });
  const outPath = join(
    outDir,
    `supplier-price-sync-${apply ? "apply" : "dry-run"}-${Date.now()}.json`,
  );
  writeFileSync(
    outPath,
    JSON.stringify(
      {
        ...report,
        auditBefore: {
          plantStamp: plantStampBefore,
          offerStamp: offerStampBefore,
          matchedPrevious: matched.map((item) => ({
            variantId: item.variantId,
            plantName: item.plantName,
            sizeLabel: item.sizeLabel,
            previous: item.previous,
            expected: item.expected,
            action: item.action,
            supplierLabel: item.supplierLabel,
          })),
        },
      },
      null,
      2,
    ),
  );

  console.log(JSON.stringify(report, null, 2));
  console.log(`audit file: ${outPath}`);

  if (report.verificationFailures.length > 0 && apply) {
    throw new Error("Post-update verification failed for one or more matched variants");
  }
  if (report.excludedPreservationFailures.length > 0 && apply) {
    throw new Error("An excluded plant size supplier price changed unexpectedly");
  }
  if (!report.retailOffersUnchanged) {
    throw new Error("Offer consumer prices changed; aborting with failure");
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
