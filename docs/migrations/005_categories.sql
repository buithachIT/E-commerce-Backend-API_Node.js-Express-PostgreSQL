-- Run once on existing databases, before deploying the code that uses it.
-- Existing products keep an empty category until their shop sets one.
CREATE TABLE IF NOT EXISTS categories (
    id SERIAL PRIMARY KEY,
    category_name VARCHAR(100) NOT NULL,
    category_slug VARCHAR(100) UNIQUE NOT NULL,
    category_thumb VARCHAR(255),
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO categories (category_name, category_slug, category_thumb, sort_order)
VALUES
  ('Women', 'women', 'https://images.unsplash.com/photo-1483985988355-763728e1935b?w=300&h=300&fit=crop&q=80', 1),
  ('Men', 'men', 'https://images.unsplash.com/photo-1617137968427-85924c800a22?w=300&h=300&fit=crop&q=80', 2),
  ('Kids', 'kids', 'https://images.unsplash.com/photo-1518831959646-742c3a14ebf7?w=300&h=300&fit=crop&q=80', 3),
  ('Shoes', 'shoes', 'https://images.unsplash.com/photo-1525966222134-fcfa99b8ae77?w=300&h=300&fit=crop&q=80', 4),
  ('Bags & Luggage', 'bags-luggage', 'https://images.unsplash.com/photo-1584917865442-de89df76afd3?w=300&h=300&fit=crop&q=80', 5),
  ('Jewelry & Accessories', 'jewelry-accessories', 'https://images.unsplash.com/photo-1630019852942-f89202989a59?w=300&h=300&fit=crop&q=80', 6),
  ('Sports & Outdoors', 'sports-outdoors', 'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=300&h=300&fit=crop&q=80', 7),
  ('Electronics', 'electronics', 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=300&h=300&fit=crop&q=80', 8)
ON CONFLICT (category_slug) DO NOTHING;

ALTER TABLE products
  ADD COLUMN IF NOT EXISTS product_category_id INTEGER
    REFERENCES categories(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_products_category ON products(product_category_id);
