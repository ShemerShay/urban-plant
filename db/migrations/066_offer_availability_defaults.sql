-- Plant Offers are available in the catalog and at every current partner location.
-- Availability rows stay in offer_availabilities. Channel checkboxes are no longer
-- the source of the default. One active catalog Offer per Sellable Variant is unchanged:
-- a second active Offer for the same variant does not gain a catalog row when one
-- already exists. Future partner locations are granted in application code when the
-- location is created.

BEGIN;

INSERT INTO offer_availabilities (offer_id, scope, partner_location_id)
SELECT o.id, 'catalog', NULL
FROM offers o
WHERE o.sellable_variant_id IS NOT NULL
  AND o.admin_hidden = false
  AND o.status <> 'active'
  AND NOT EXISTS (
    SELECT 1
    FROM offer_availabilities a
    WHERE a.offer_id = o.id
      AND a.scope = 'catalog'
  )
ON CONFLICT ON CONSTRAINT offer_availabilities_offer_scope_location_key DO NOTHING;

INSERT INTO offer_availabilities (offer_id, scope, partner_location_id)
SELECT picked.id, 'catalog', NULL
FROM (
  SELECT DISTINCT ON (o.sellable_variant_id) o.id
  FROM offers o
  WHERE o.sellable_variant_id IS NOT NULL
    AND o.admin_hidden = false
    AND o.status = 'active'
    AND NOT EXISTS (
      SELECT 1
      FROM offer_availabilities a
      WHERE a.offer_id = o.id
        AND a.scope = 'catalog'
    )
    AND NOT EXISTS (
      SELECT 1
      FROM offers other
      INNER JOIN offer_availabilities a
        ON a.offer_id = other.id
       AND a.scope = 'catalog'
      WHERE other.sellable_variant_id = o.sellable_variant_id
        AND other.status = 'active'
        AND other.admin_hidden = false
        AND other.id <> o.id
    )
  ORDER BY o.sellable_variant_id, o.created_at ASC, o.id ASC
) picked
ON CONFLICT ON CONSTRAINT offer_availabilities_offer_scope_location_key DO NOTHING;

INSERT INTO offer_availabilities (offer_id, scope, partner_location_id)
SELECT o.id, 'partner_location', loc.id
FROM offers o
CROSS JOIN partner_locations loc
WHERE o.sellable_variant_id IS NOT NULL
  AND o.admin_hidden = false
ON CONFLICT ON CONSTRAINT offer_availabilities_offer_scope_location_key DO NOTHING;

COMMIT;
