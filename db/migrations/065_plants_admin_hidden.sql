-- Plants stay in the database when history or stock records still point at them.
-- plant_variants.plant_id has no ON DELETE CASCADE, and sizes are restricted by
-- inventory history, placements, offers, and POS. Deleting the plant row raises
-- a foreign-key error (HTTP 500) even when the plant has no active Offer.
-- admin_hidden removes the plant from Admin and the catalog without deleting
-- orders, payments, placements, POS assignments, or analytics rows.
-- Offers for that plant are hidden and lose availability rows, so they cannot
-- be purchased or reactivated. Application code does not set this while an
-- active Offer, current POS assignment, unfinished payment, open placement,
-- or active catalog hold exists.

BEGIN;

ALTER TABLE plants
  ADD COLUMN IF NOT EXISTS admin_hidden boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION remove_plant_from_admin(p_plant_id text)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public
AS $remove_plant$
DECLARE
  v_action text;
  v_spots jsonb := '[]'::jsonb;
  v_payments jsonb := '[]'::jsonb;
  v_placements jsonb := '[]'::jsonb;
BEGIN
  PERFORM 1
  FROM plants
  WHERE id = p_plant_id
    AND admin_hidden = false
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('action', 'missing');
  END IF;

  PERFORM 1
  FROM plant_variants
  WHERE plant_id = p_plant_id
  FOR UPDATE;

  PERFORM 1
  FROM offers
  WHERE product_id = p_plant_id
  FOR UPDATE;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', p.id::text,
    'posName', p.pos_name,
    'status', p.status,
    'spotSlug', p.spot_slug
  ) ORDER BY p.pos_name, p.id), '[]'::jsonb)
  INTO v_spots
  FROM pos_spots p
  WHERE p.plant_variant_id IN (SELECT id FROM plant_variants WHERE plant_id = p_plant_id)
     OR p.current_offer_id IN (SELECT id FROM offers WHERE product_id = p_plant_id);

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', pa.id::text,
    'status', pa.status
  ) ORDER BY pa.id), '[]'::jsonb)
  INTO v_payments
  FROM payment_attempts pa
  WHERE pa.status IN ('created', 'awaiting_payment', 'needs_reconciliation')
    AND (
      pa.product_id = p_plant_id
      OR pa.offer_id IN (SELECT id FROM offers WHERE product_id = p_plant_id)
    );

  SELECT COALESCE(jsonb_agg(jsonb_build_object('id', open_id) ORDER BY open_id), '[]'::jsonb)
  INTO v_placements
  FROM (
    SELECT c.id::text AS open_id
    FROM placement_cycles c
    WHERE c.ended_at IS NULL
      AND (
        c.plant_id = p_plant_id
        OR c.plant_variant_id IN (SELECT id FROM plant_variants WHERE plant_id = p_plant_id)
      )
    UNION
    SELECT s.id::text AS open_id
    FROM placement_segments s
    WHERE s.ended_at IS NULL
      AND s.offer_id IN (SELECT id FROM offers WHERE product_id = p_plant_id)
  ) open_rows;

  IF EXISTS (
    SELECT 1
    FROM offers
    WHERE product_id = p_plant_id
      AND status = 'active'
      AND admin_hidden = false
  ) THEN
    v_action := 'active_offer';
  ELSIF jsonb_array_length(v_spots) > 0 THEN
    v_action := 'pos';
  ELSIF jsonb_array_length(v_payments) > 0 THEN
    v_action := 'payment';
  ELSIF jsonb_array_length(v_placements) > 0 THEN
    v_action := 'placement';
  ELSIF EXISTS (
    SELECT 1
    FROM catalog_stock_holds h
    INNER JOIN plant_variants pv ON pv.id = h.plant_variant_id
    WHERE pv.plant_id = p_plant_id
      AND h.status = 'active'
      AND h.expires_at > now()
  ) THEN
    v_action := 'hold';
  ELSIF EXISTS (
    SELECT 1 FROM orders o WHERE o.product_id = p_plant_id
    UNION ALL
    SELECT 1 FROM order_items oi
    WHERE oi.plant_id = p_plant_id
       OR oi.plant_variant_id IN (SELECT id FROM plant_variants WHERE plant_id = p_plant_id)
       OR oi.offer_id IN (SELECT id FROM offers WHERE product_id = p_plant_id)
    UNION ALL
    SELECT 1 FROM payment_attempts pa
    WHERE pa.product_id = p_plant_id
       OR pa.offer_id IN (SELECT id FROM offers WHERE product_id = p_plant_id)
    UNION ALL
    SELECT 1 FROM events e
    WHERE e.product_id = p_plant_id
       OR e.offer_id IN (SELECT id FROM offers WHERE product_id = p_plant_id)
    UNION ALL
    SELECT 1 FROM placement_cycles c
    WHERE c.plant_id = p_plant_id
       OR c.plant_variant_id IN (SELECT id FROM plant_variants WHERE plant_id = p_plant_id)
    UNION ALL
    SELECT 1 FROM placement_segments s
    WHERE s.offer_id IN (SELECT id FROM offers WHERE product_id = p_plant_id)
       OR s.sellable_variant_id IN (
         SELECT sv.id
         FROM sellable_variants sv
         INNER JOIN plant_variants pv ON pv.id = sv.plant_variant_id
         WHERE pv.plant_id = p_plant_id
       )
    UNION ALL
    SELECT 1
    FROM inventory_history ih
    INNER JOIN plant_variants pv ON pv.id = ih.variant_id
    WHERE pv.plant_id = p_plant_id
    UNION ALL
    SELECT 1
    FROM catalog_stock_holds h
    INNER JOIN plant_variants pv ON pv.id = h.plant_variant_id
    WHERE pv.plant_id = p_plant_id
    UNION ALL
    SELECT 1 FROM offers o
    WHERE o.product_id = p_plant_id
      AND o.admin_hidden = true
  ) THEN
    v_action := 'hide';
  ELSE
    v_action := 'delete';
  END IF;

  IF v_action = 'hide' THEN
    UPDATE plants
    SET admin_hidden = true,
        catalog_published = false
    WHERE id = p_plant_id;

    UPDATE offers
    SET admin_hidden = true
    WHERE product_id = p_plant_id
      AND admin_hidden = false;

    DELETE FROM offer_availabilities
    WHERE offer_id IN (SELECT id FROM offers WHERE product_id = p_plant_id);
  ELSIF v_action = 'delete' THEN
    BEGIN
      DELETE FROM offers
      WHERE product_id = p_plant_id;

      DELETE FROM sellable_variants
      WHERE plant_variant_id IN (SELECT id FROM plant_variants WHERE plant_id = p_plant_id);

      DELETE FROM inventory
      WHERE variant_id IN (SELECT id FROM plant_variants WHERE plant_id = p_plant_id);

      DELETE FROM plant_variants
      WHERE plant_id = p_plant_id;

      DELETE FROM plants
      WHERE id = p_plant_id;
    EXCEPTION
      WHEN foreign_key_violation THEN
        UPDATE plants
        SET admin_hidden = true,
            catalog_published = false
        WHERE id = p_plant_id;

        UPDATE offers
        SET admin_hidden = true
        WHERE product_id = p_plant_id
          AND admin_hidden = false;

        DELETE FROM offer_availabilities
        WHERE offer_id IN (SELECT id FROM offers WHERE product_id = p_plant_id);

        v_action := 'hide';
    END;
  END IF;

  RETURN jsonb_build_object(
    'action', v_action,
    'spots', v_spots,
    'payments', v_payments,
    'placements', v_placements
  );
END;
$remove_plant$;

COMMIT;
