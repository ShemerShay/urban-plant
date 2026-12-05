-- Post-purchase customer feedback linked to an existing order.
-- Optional name/phone are only for POS pickup when the order has no customer details.
-- Do not duplicate order customer fields that are already available via order_id.

BEGIN;

CREATE TABLE IF NOT EXISTS order_feedback (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id         uuid NOT NULL REFERENCES orders (order_id) ON DELETE RESTRICT,
  feedback_text    text NOT NULL,
  customer_name    text,
  customer_phone   text,
  source           text NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT order_feedback_text_nonempty
    CHECK (char_length(btrim(feedback_text)) > 0),
  CONSTRAINT order_feedback_source_check
    CHECK (source IN ('catalog', 'partner'))
);

CREATE INDEX IF NOT EXISTS order_feedback_order_id_idx
  ON order_feedback (order_id);

CREATE INDEX IF NOT EXISTS order_feedback_created_at_idx
  ON order_feedback (created_at DESC);

COMMIT;
