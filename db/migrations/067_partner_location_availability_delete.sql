-- Creating a partner location grants that location to every visible plant Offer.
-- Those grants used ON DELETE RESTRICT, so a location with no POS spots and no
-- pockets could no longer be deleted. Availability is a grant, not history.
-- Deleting the location removes its grants. POS spots and pockets still
-- reference partner_locations without cascade, so an occupied location stays.

BEGIN;

ALTER TABLE offer_availabilities
  DROP CONSTRAINT offer_availabilities_partner_location_id_fkey;

ALTER TABLE offer_availabilities
  ADD CONSTRAINT offer_availabilities_partner_location_id_fkey
  FOREIGN KEY (partner_location_id)
  REFERENCES partner_locations (id)
  ON DELETE CASCADE;

COMMIT;
