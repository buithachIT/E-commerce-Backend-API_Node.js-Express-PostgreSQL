-- Run once on existing databases.
-- Voucher codes become unique per shop instead of across all shops.
BEGIN;

ALTER TABLE discounts
  DROP CONSTRAINT IF EXISTS discounts_discount_code_key,
  DROP CONSTRAINT IF EXISTS unique_discount_shop_code;

ALTER TABLE discounts
  ADD CONSTRAINT unique_discount_shop_code UNIQUE (discount_shopId, discount_code);

COMMIT;
