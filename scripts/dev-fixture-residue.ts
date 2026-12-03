/**
 * Removes development verification rows by the name/id prefix the script owns.
 * Refuses prefixes outside those families. Does not delete a fixture when a
 * POS spot, order, payment, or placement still points at it — the verifier
 * has to remove those rows first, because they may be shared business records.
 *
 * Callers must delete dependent POS/order/payment/placement rows first, then
 * invoke this helper, and must rethrow cleanup failures (never swallow them).
 */

type Sql = (
  strings: TemplateStringsArray,
  ...values: unknown[]
) => Promise<unknown[]>;

/** Owned prefixes for DB-writing verification scripts. Keep in sync with those scripts. */
export const DEV_FIXTURE_FAMILIES = [
  "catalog-shop-verify-",
  "catalog-cart-verify-",
  "catalog-admin-verify-",
  "catalog-cutover-",
  "offer-patch-",
  "offer-sv-",
  "sellable-",
  "occ-a-",
  "occ-flower-",
  "occ-legacy-",
  "s6-",
  "ph-",
  "partner-ph-",
  "inv-b-",
  "seg-",
  "cyc-",
  "adjust-",
  "verify-finance-",
  "commission-verify-",
] as const;

const FAMILIES: readonly string[] = DEV_FIXTURE_FAMILIES;

export type FixtureResidueCounts = {
  plants: number;
  sellableVariants: number;
  offers: number;
  pots: number;
  partners: number;
  commissionTiers: number;
};

export type FixtureResidueScan = {
  plants: { id: string; name: string }[];
  pots: { id: string; name: string }[];
  partners: { id: string; name: string }[];
  offers: { id: string }[];
};

function assertPrefix(prefix: string): void {
  if (!/^[a-z0-9-]{3,80}$/.test(prefix)) {
    throw new Error(`Refusing fixture prefix: ${prefix}`);
  }
  if (!FAMILIES.some((family) => prefix.startsWith(family))) {
    throw new Error(`Refusing fixture prefix outside a verification family: ${prefix}`);
  }
}

function like(prefix: string): string {
  assertPrefix(prefix);
  return `${prefix}%`;
}

async function count(sql: Sql, query: Promise<unknown[]>): Promise<number> {
  const rows = (await query) as { n: number }[];
  return Number(rows[0]?.n ?? 0);
}

async function assertPlantRefsClear(sql: Sql, pattern: string): Promise<void> {
  const blocking = await count(
    sql,
    sql`
      SELECT (
        (SELECT count(*) FROM pos_spots s
          WHERE s.plant_variant_id IN (
            SELECT pv.id FROM plant_variants pv
            JOIN plants p ON p.id = pv.plant_id
            WHERE p.name LIKE ${pattern}
          )
          OR s.current_offer_id IN (
            SELECT o.id FROM offers o
            JOIN plants p ON p.id = o.product_id
            WHERE p.name LIKE ${pattern}
          ))
        + (SELECT count(*) FROM orders o
          WHERE o.product_id IN (SELECT id FROM plants WHERE name LIKE ${pattern})
             OR o.offer_id IN (
               SELECT id FROM offers
               WHERE product_id IN (SELECT id FROM plants WHERE name LIKE ${pattern})
             ))
        + (SELECT count(*) FROM order_items oi
          WHERE oi.plant_id IN (SELECT id FROM plants WHERE name LIKE ${pattern})
             OR oi.plant_variant_id IN (
               SELECT pv.id FROM plant_variants pv
               JOIN plants p ON p.id = pv.plant_id
               WHERE p.name LIKE ${pattern}
             )
             OR oi.offer_id IN (
               SELECT id FROM offers
               WHERE product_id IN (SELECT id FROM plants WHERE name LIKE ${pattern})
             ))
        + (SELECT count(*) FROM payment_attempts pa
          WHERE pa.product_id IN (SELECT id FROM plants WHERE name LIKE ${pattern})
             OR pa.offer_id IN (
               SELECT id FROM offers
               WHERE product_id IN (SELECT id FROM plants WHERE name LIKE ${pattern})
             ))
        + (SELECT count(*) FROM placement_cycles c
          WHERE c.plant_id IN (SELECT id FROM plants WHERE name LIKE ${pattern})
             OR c.plant_variant_id IN (
               SELECT pv.id FROM plant_variants pv
               JOIN plants p ON p.id = pv.plant_id
               WHERE p.name LIKE ${pattern}
             ))
        + (SELECT count(*) FROM placement_segments g
          WHERE g.offer_id IN (
              SELECT id FROM offers
              WHERE product_id IN (SELECT id FROM plants WHERE name LIKE ${pattern})
            )
             OR g.sellable_variant_id IN (
               SELECT sv.id FROM sellable_variants sv
               JOIN plant_variants pv ON pv.id = sv.plant_variant_id
               JOIN plants p ON p.id = pv.plant_id
               WHERE p.name LIKE ${pattern}
             ))
      )::int AS n
    `,
  );
  if (blocking > 0) {
    throw new Error(
      `Fixture plants matching ${pattern} still have POS, order, payment, or placement rows`,
    );
  }
}

async function removePlants(sql: Sql, prefixes: string[]): Promise<Pick<
  FixtureResidueCounts,
  "plants" | "sellableVariants" | "offers"
>> {
  let plants = 0;
  let sellableVariants = 0;
  let offers = 0;
  for (const prefix of prefixes) {
    const pattern = like(prefix);
    const found = await count(
      sql,
      sql`SELECT count(*)::int AS n FROM plants WHERE name LIKE ${pattern}`,
    );
    if (found === 0) continue;
    sellableVariants += await count(
      sql,
      sql`
        SELECT count(*)::int AS n
        FROM sellable_variants sv
        JOIN plant_variants pv ON pv.id = sv.plant_variant_id
        JOIN plants p ON p.id = pv.plant_id
        WHERE p.name LIKE ${pattern}
      `,
    );
    offers += await count(
      sql,
      sql`
        SELECT count(*)::int AS n
        FROM offers o
        JOIN plants p ON p.id = o.product_id
        WHERE p.name LIKE ${pattern}
      `,
    );
    await assertPlantRefsClear(sql, pattern);
    await sql`
      DELETE FROM catalog_stock_holds
      WHERE plant_variant_id IN (
        SELECT pv.id FROM plant_variants pv
        JOIN plants p ON p.id = pv.plant_id
        WHERE p.name LIKE ${pattern}
      )
    `;
    await sql`
      DELETE FROM offer_availabilities
      WHERE offer_id IN (
        SELECT o.id FROM offers o
        JOIN plants p ON p.id = o.product_id
        WHERE p.name LIKE ${pattern}
      )
    `;
    await sql`
      DELETE FROM offers
      WHERE product_id IN (SELECT id FROM plants WHERE name LIKE ${pattern})
    `;
    await sql`
      DELETE FROM sellable_variants
      WHERE plant_variant_id IN (
        SELECT pv.id FROM plant_variants pv
        JOIN plants p ON p.id = pv.plant_id
        WHERE p.name LIKE ${pattern}
      )
    `;
    await sql`
      DELETE FROM inventory_history
      WHERE variant_id IN (
        SELECT pv.id FROM plant_variants pv
        JOIN plants p ON p.id = pv.plant_id
        WHERE p.name LIKE ${pattern}
      )
    `;
    await sql`
      DELETE FROM inventory
      WHERE variant_id IN (
        SELECT pv.id FROM plant_variants pv
        JOIN plants p ON p.id = pv.plant_id
        WHERE p.name LIKE ${pattern}
      )
    `;
    await sql`
      DELETE FROM plant_variants
      WHERE plant_id IN (SELECT id FROM plants WHERE name LIKE ${pattern})
    `;
    await sql`DELETE FROM plants WHERE name LIKE ${pattern}`;
    plants += found;
  }
  return { plants, sellableVariants, offers };
}

async function removeOffersById(sql: Sql, prefixes: string[]): Promise<number> {
  let offers = 0;
  for (const prefix of prefixes) {
    const pattern = like(prefix);
    const found = await count(
      sql,
      sql`SELECT count(*)::int AS n FROM offers WHERE id LIKE ${pattern}`,
    );
    if (found === 0) continue;
    const blocking = await count(
      sql,
      sql`
        SELECT (
          (SELECT count(*) FROM pos_spots s WHERE s.current_offer_id IN (SELECT id FROM offers WHERE id LIKE ${pattern}))
          + (SELECT count(*) FROM orders o WHERE o.offer_id IN (SELECT id FROM offers WHERE id LIKE ${pattern}))
          + (SELECT count(*) FROM order_items oi WHERE oi.offer_id IN (SELECT id FROM offers WHERE id LIKE ${pattern}))
          + (SELECT count(*) FROM payment_attempts pa WHERE pa.offer_id IN (SELECT id FROM offers WHERE id LIKE ${pattern}))
          + (SELECT count(*) FROM placement_segments g WHERE g.offer_id IN (SELECT id FROM offers WHERE id LIKE ${pattern}))
        )::int AS n
      `,
    );
    if (blocking > 0) {
      throw new Error(`Fixture offers matching ${pattern} are still referenced`);
    }
    await sql`
      DELETE FROM offer_availabilities
      WHERE offer_id IN (SELECT id FROM offers WHERE id LIKE ${pattern})
    `;
    await sql`DELETE FROM offers WHERE id LIKE ${pattern}`;
    offers += found;
  }
  return offers;
}

async function removePots(sql: Sql, prefixes: string[]): Promise<number> {
  let pots = 0;
  for (const prefix of prefixes) {
    const pattern = like(prefix);
    const found = await count(
      sql,
      sql`SELECT count(*)::int AS n FROM pots WHERE name LIKE ${pattern}`,
    );
    if (found === 0) continue;
    const blocking = await count(
      sql,
      sql`
        SELECT (
          (SELECT count(*) FROM sellable_variants sv
            JOIN pots pot ON pot.id = sv.pot_id
            WHERE pot.name LIKE ${pattern})
          + (SELECT count(*) FROM pos_spots s
            JOIN pots pot ON pot.id = s.pot_id
            WHERE pot.name LIKE ${pattern})
          + (SELECT count(*) FROM placement_segments g
            JOIN pots pot ON pot.id = g.pot_id
            WHERE pot.name LIKE ${pattern})
          + (SELECT count(*) FROM catalog_stock_holds h
            JOIN pots pot ON pot.id = h.pot_id
            WHERE pot.name LIKE ${pattern})
        )::int AS n
      `,
    );
    if (blocking > 0) {
      throw new Error(`Fixture pots matching ${pattern} are still used`);
    }
    await sql`DELETE FROM pots WHERE name LIKE ${pattern}`;
    pots += found;
  }
  return pots;
}

async function removePartners(sql: Sql, prefixes: string[]): Promise<Pick<
  FixtureResidueCounts,
  "partners" | "commissionTiers"
>> {
  let partners = 0;
  let commissionTiers = 0;
  for (const prefix of prefixes) {
    const pattern = like(prefix);
    const found = await count(
      sql,
      sql`
        SELECT count(*)::int AS n
        FROM partners
        WHERE name LIKE ${pattern} OR id LIKE ${pattern}
      `,
    );
    if (found === 0) continue;
    const blocking = await count(
      sql,
      sql`
        SELECT (
          (SELECT count(*) FROM orders o
            JOIN partners p ON p.id = o.partner_id
            WHERE p.name LIKE ${pattern} OR p.id LIKE ${pattern})
          + (SELECT count(*) FROM finance_entries f
            JOIN partners p ON p.id = f.partner_id
            WHERE p.name LIKE ${pattern} OR p.id LIKE ${pattern})
          + (SELECT count(*) FROM finance_inventory_allocations a
            JOIN partners p ON p.id = a.partner_id
            WHERE p.name LIKE ${pattern} OR p.id LIKE ${pattern})
          + (SELECT count(*) FROM pos_spots s
            JOIN partner_locations l ON l.id = s.partner_location_id
            JOIN partners p ON p.id = l.partner_id
            WHERE p.name LIKE ${pattern} OR p.id LIKE ${pattern})
          + (SELECT count(*) FROM orders o
            JOIN partner_locations l ON l.id = o.partner_location_id
            JOIN partners p ON p.id = l.partner_id
            WHERE p.name LIKE ${pattern} OR p.id LIKE ${pattern})
        )::int AS n
      `,
    );
    if (blocking > 0) {
      throw new Error(`Fixture partners matching ${pattern} still have orders, finance, or POS`);
    }
    commissionTiers += await count(
      sql,
      sql`
        SELECT count(*)::int AS n
        FROM partner_commission_tiers t
        JOIN partners p ON p.id = t.partner_id
        WHERE p.name LIKE ${pattern} OR p.id LIKE ${pattern}
      `,
    );
    await sql`
      DELETE FROM pockets
      WHERE partner_location_id IN (
        SELECT l.id FROM partner_locations l
        JOIN partners p ON p.id = l.partner_id
        WHERE p.name LIKE ${pattern} OR p.id LIKE ${pattern}
      )
    `;
    await sql`
      DELETE FROM offer_availabilities
      WHERE partner_location_id IN (
        SELECT l.id FROM partner_locations l
        JOIN partners p ON p.id = l.partner_id
        WHERE p.name LIKE ${pattern} OR p.id LIKE ${pattern}
      )
    `;
    await sql`
      DELETE FROM partner_locations
      WHERE partner_id IN (
        SELECT id FROM partners WHERE name LIKE ${pattern} OR id LIKE ${pattern}
      )
    `;
    await sql`
      DELETE FROM partner_commission_tiers
      WHERE partner_id IN (
        SELECT id FROM partners WHERE name LIKE ${pattern} OR id LIKE ${pattern}
      )
    `;
    await sql`DELETE FROM partners WHERE name LIKE ${pattern} OR id LIKE ${pattern}`;
    partners += found;
  }
  return { partners, commissionTiers };
}

export async function removeDevFixtureResidue(
  sql: Sql,
  input: {
    plantPrefixes?: string[];
    potPrefixes?: string[];
    partnerPrefixes?: string[];
    offerIdPrefixes?: string[];
  },
): Promise<FixtureResidueCounts> {
  const plants = await removePlants(sql, input.plantPrefixes ?? []);
  const idOffers = await removeOffersById(sql, input.offerIdPrefixes ?? []);
  const pots = await removePots(sql, input.potPrefixes ?? []);
  const partners = await removePartners(sql, input.partnerPrefixes ?? []);
  return {
    plants: plants.plants,
    sellableVariants: plants.sellableVariants,
    offers: plants.offers + idOffers,
    pots,
    partners: partners.partners,
    commissionTiers: partners.commissionTiers,
  };
}

/** Scan for leftover rows whose id/name starts with a known verification family. */
export async function scanDevFixtureResidue(sql: Sql): Promise<FixtureResidueScan> {
  const plants: FixtureResidueScan["plants"] = [];
  const pots: FixtureResidueScan["pots"] = [];
  const partners: FixtureResidueScan["partners"] = [];
  const offers: FixtureResidueScan["offers"] = [];

  for (const family of FAMILIES) {
    const pattern = `${family}%`;
    const plantRows = (await sql`
      SELECT id, name FROM plants WHERE name LIKE ${pattern} ORDER BY name
    `) as { id: string; name: string }[];
    plants.push(...plantRows);
    const potRows = (await sql`
      SELECT id, name FROM pots WHERE name LIKE ${pattern} ORDER BY name
    `) as { id: string; name: string }[];
    pots.push(...potRows);
    const partnerRows = (await sql`
      SELECT id, name FROM partners
      WHERE name LIKE ${pattern} OR id LIKE ${pattern}
      ORDER BY name
    `) as { id: string; name: string }[];
    partners.push(...partnerRows);
    const offerRows = (await sql`
      SELECT id FROM offers WHERE id LIKE ${pattern} ORDER BY id
    `) as { id: string }[];
    offers.push(...offerRows);
  }

  return { plants, pots, partners, offers };
}

export async function assertNoDevFixtureResidue(sql: Sql): Promise<void> {
  const scan = await scanDevFixtureResidue(sql);
  const total =
    scan.plants.length + scan.pots.length + scan.partners.length + scan.offers.length;
  if (total === 0) return;
  throw new Error(
    `Dev fixture residue remains: plants=${scan.plants.length} pots=${scan.pots.length} partners=${scan.partners.length} offers=${scan.offers.length}`,
  );
}

/**
 * Run fixture cleanup and surface failures. Prefer this over `.catch(() => undefined)`.
 * Re-throws the cleanup error so CI/local runs fail loudly when residue would remain.
 */
export async function cleanupDevFixturesOrThrow(
  label: string,
  cleanup: () => Promise<void>,
): Promise<void> {
  try {
    await cleanup();
  } catch (error) {
    console.error(`${label} cleanup FAILED`, error);
    throw error;
  }
}
