-- Correct pots.diameter_cm from the pot name when the name has one
-- unambiguous standalone integer (1–3 digits, not glued to a letter).
-- The name is the source of truth in that case: overwrite a wrong stored
-- value, and fill NULL. Leave names unchanged. Leave pots without a clear
-- diameter unchanged. Safe to re-run.

BEGIN;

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
) AS picked
WHERE pot.id = picked.id
  AND picked.diameter_cm IS NOT NULL
  AND (
    pot.diameter_cm IS NULL
    OR pot.diameter_cm IS DISTINCT FROM picked.diameter_cm
  );

COMMIT;
