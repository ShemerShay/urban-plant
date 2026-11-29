-- Catalog dimensions.
-- Pot diameter already lives on pots.diameter_cm (migration 051). Do not add it again.
-- Plant height belongs to the plant size (plant_variants). Heights stay NULL
-- for the admin to enter. This does not change prices, stock, offers, or names.
--
-- Backfill pots.diameter_cm only when it is still NULL and the name has one
-- unambiguous standalone integer (1–3 digits, not glued to a letter).
-- A decimal, a range, or disagreeing English and Hebrew numbers stay NULL.
-- A diameter that is already stored is never overwritten, even when the name
-- number is different. Running this again changes nothing.

BEGIN;

ALTER TABLE plant_variants
  ADD COLUMN IF NOT EXISTS height_min_cm numeric(6, 2),
  ADD COLUMN IF NOT EXISTS height_max_cm numeric(6, 2);

ALTER TABLE plant_variants
  DROP CONSTRAINT IF EXISTS plant_variants_height_min_cm_positive;

ALTER TABLE plant_variants
  ADD CONSTRAINT plant_variants_height_min_cm_positive
  CHECK (height_min_cm IS NULL OR height_min_cm > 0);

ALTER TABLE plant_variants
  DROP CONSTRAINT IF EXISTS plant_variants_height_max_cm_positive;

ALTER TABLE plant_variants
  ADD CONSTRAINT plant_variants_height_max_cm_positive
  CHECK (height_max_cm IS NULL OR height_max_cm > 0);

ALTER TABLE plant_variants
  DROP CONSTRAINT IF EXISTS plant_variants_height_range;

ALTER TABLE plant_variants
  ADD CONSTRAINT plant_variants_height_range
  CHECK (
    height_min_cm IS NULL
    OR height_max_cm IS NULL
    OR height_min_cm <= height_max_cm
  );

UPDATE pots AS pot
SET diameter_cm = picked.diameter_cm
FROM (
  SELECT
    p.id,
    CASE
      WHEN cardinality(numbers.name_numbers) = 1
       AND numbers.name_numbers[1] > 0
       AND (
         numbers.he_numbers IS NULL
         OR cardinality(numbers.he_numbers) = 0
         OR (
           cardinality(numbers.he_numbers) = 1
           AND numbers.he_numbers[1] = numbers.name_numbers[1]
         )
       )
        THEN numbers.name_numbers[1]
      WHEN cardinality(numbers.he_numbers) = 1
       AND numbers.he_numbers[1] > 0
       AND (numbers.name_numbers IS NULL OR cardinality(numbers.name_numbers) = 0)
        THEN numbers.he_numbers[1]
      ELSE NULL
    END AS diameter_cm
  FROM pots p
  CROSS JOIN LATERAL (
    SELECT
      (
        SELECT array_agg(DISTINCT m[1]::numeric(6, 2))
        FROM regexp_matches(
          p.name,
          '(?:^|[^0-9A-Za-z])([0-9]{1,3})(?=[^0-9A-Za-z]|$)',
          'g'
        ) AS m
      ) AS name_numbers,
      (
        SELECT array_agg(DISTINCT m[1]::numeric(6, 2))
        FROM regexp_matches(
          COALESCE(p.name_he, ''),
          '(?:^|[^0-9A-Za-z])([0-9]{1,3})(?=[^0-9A-Za-z]|$)',
          'g'
        ) AS m
      ) AS he_numbers
  ) AS numbers
  WHERE p.diameter_cm IS NULL
) AS picked
WHERE pot.id = picked.id
  AND picked.diameter_cm IS NOT NULL
  AND pot.diameter_cm IS NULL;

COMMIT;
