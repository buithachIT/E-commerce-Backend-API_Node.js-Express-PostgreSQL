-- Run once on databases created from a docs/schema.sql that lacked these columns.
-- Columns that already exist are left unchanged.
-- Products that gain is_draft / is_published here start as unpublished drafts.
ALTER TABLE products
  ADD COLUMN IF NOT EXISTS product_slug TEXT,
  ADD COLUMN IF NOT EXISTS product_ratings_average DECIMAL(2, 1)
    CHECK (product_ratings_average BETWEEN 1 AND 5),
  ADD COLUMN IF NOT EXISTS is_draft BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS textsearchable_index_col TSVECTOR GENERATED ALWAYS AS (
    to_tsvector('english', product_name || ' ' || COALESCE(product_description, ''))
  ) STORED;

CREATE INDEX IF NOT EXISTS idx_products_textsearch
  ON products USING GIN (textsearchable_index_col);
