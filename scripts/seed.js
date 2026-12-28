"use strict";

// Adds a demo shop with published sample products (prices in VND).
// Development only. Safe to run again: existing products are skipped.
require("dotenv").config({ quiet: true });

if (["production", "prod"].includes(process.env.NODE_ENV)) {
  console.error("Refusing to seed: NODE_ENV is production.");
  process.exit(1);
}

const bcrypt = require("bcrypt");
const { pool } = require("../src/dbs/init.postgres");
const { ProductFactory } = require("../src/services/product.service");

const DEMO_SHOP = {
  email: "demo-shop@example.com",
  user_name: "Demo Shop",
  password: "demo123456",
};

// Last value: id of a photo on images.unsplash.com (free Unsplash License)
// [name, description, price, quantity, manufacturer, model, color, category, photo]
const ELECTRONICS = [
  ["Wireless Noise Cancelling Headphones", "Over-ear Bluetooth headphones with 30 hours of battery life.", 2490000, 40, "Soundly", "SL-700", "Black", "electronics", "1618366712010-f4ae9c647dcb"],
  ["True Wireless Earbuds", "Compact Bluetooth earbuds with a charging case.", 890000, 120, "Soundly", "Buds 2", "White", "electronics", "1572569511254-d8f925fe2cbb"],
  ["Mechanical Keyboard 75%", "Hot-swappable mechanical keyboard with RGB lighting.", 1590000, 35, "Keylab", "K75", "Black", "electronics", "1618384887929-16ec33fab9ef"],
  ["Ergonomic Wireless Mouse", "Silent wireless mouse for long working days.", 590000, 80, "Keylab", "M3", "Black", "electronics", "1615663245857-ac93bb7c39e7"],
  ["27-inch 4K Monitor", "IPS display with USB-C charging for laptops.", 7990000, 15, "Viewmax", "VM27U", "Silver", "electronics", "1586210579191-33b45e38fa2c"],
  ["Smart Watch", "Fitness watch with heart rate and sleep tracking.", 3290000, 50, "Pulse", "P5", "Black", "electronics", "1546868871-7041f2a55e12"],
  ["Portable Power Bank 20000mAh", "Fast charging power bank with two USB-C ports.", 750000, 100, "Voltix", "V20", "Red", "electronics", "1594843665794-446ce915d840"],
  ["Portable Bluetooth Speaker", "Waterproof wireless speaker for travel.", 1190000, 3, "Soundly", "Go 1", "Black", "electronics", "1589003077984-894e133dabab"],
];

// [name, description, price, quantity, brand, size, material, category, photo]
const CLOTHING = [
  ["Basic Cotton T-Shirt", "Soft everyday t-shirt with a regular fit.", 199000, 200, "Nas Basics", "M", "Cotton", "men", "1521572163474-6864f9cf17ab"],
  ["Oversized Hoodie", "Warm fleece hoodie with a relaxed fit.", 459000, 70, "Nas Basics", "L", "Fleece", "men", "1556821840-3a63f95609a7"],
  ["Slim Fit Jeans", "Stretch denim jeans in dark blue.", 599000, 60, "Denim Co", "32", "Denim", "men", "1542272604-787c3835535d"],
  ["Casual Button-Up Shirt", "Breathable long-sleeve shirt for work or weekends.", 429000, 45, "Saigon Wear", "L", "Cotton", "men", "1602810318383-e386cc2a3ccf"],
  ["Floral Midi Dress", "Flowing dress with a floral print.", 549000, 30, "Saigon Wear", "S", "Viscose", "women", "1496747611176-843222e1e57c"],
  ["Wool Blend Sweater", "Classic crew neck sweater for cool weather.", 649000, 1, "Denim Co", "M", "Wool", "women", "1631541909061-71e349d1f203"],
  ["Water-Resistant Backpack", "Light everyday backpack with a padded laptop sleeve.", 690000, 25, "Outrun", "20L", "Polyester", "sports-outdoors", "1553062407-98eeb64c6a62"],
  ["Lightweight Running Shoes", "Cushioned running shoes with a breathable upper.", 1290000, 90, "Outrun", "42", "Mesh", "sports-outdoors", "1539185441755-769473a23570"],
  ["Kids Basic T-Shirt", "Soft cotton t-shirt for kids.", 149000, 55, "Little Nas", "6Y", "Cotton", "kids", "1622290291468-a28f7a7dc6a8"],
  ["Kids Hooded Coat", "Warm hooded coat for outdoor play.", 520000, 20, "Little Nas", "8Y", "Polyester", "kids", "1503919545889-aef636e10ad4"],
  ["Classic White Sneakers", "Everyday high-top sneakers.", 790000, 65, "Outrun", "41", "Leather", "shoes", "1512374382149-233c42b6a83b"],
  ["Suede Ankle Boots", "Pull-on ankle boots with elastic sides.", 1150000, 18, "Denim Co", "38", "Suede", "shoes", "1608629601270-a0007becead3"],
  ["Canvas Tote Bag", "Roomy tote bag for daily errands.", 220000, 110, "Nas Basics", "One size", "Canvas", "bags-luggage", "1544816155-12df9643f363"],
  ["Cabin Suitcase 20-inch", "Lightweight carry-on suitcase with four wheels.", 1490000, 22, "Outrun", "20 inch", "Polycarbonate", "bags-luggage", "1581553680321-4fffae59fccd"],
  ["Ribbed Knit Beanie", "Stretchy winter beanie.", 159000, 75, "Nas Basics", "One size", "Acrylic", "jewelry-accessories", "1510598969022-c4c6c5d05769"],
  ["Gold Hoop Earrings", "Small twisted hoop earrings.", 350000, 40, "Saigon Wear", "One size", "Gold-plated", "jewelry-accessories", "1617038220319-276d3cfab638"],
];

const toPayload = (type, attributeNames, row) => {
  const [name, description, price, quantity, ...rest] = row;
  const [categorySlug, photoId] = rest.slice(-2);
  const attributes = rest.slice(0, -2);
  return {
    category_slug: categorySlug,
    product_type: type,
    product_name: name,
    product_description: description,
    product_price: price,
    product_quantity: quantity,
    product_thumb: `https://images.unsplash.com/photo-${photoId}?w=600&h=600&fit=crop&q=80`,
    product_attributes: Object.fromEntries(
      attributeNames.map((key, index) => [key, attributes[index]]),
    ),
    is_draft: false,
    is_published: true,
  };
};

const PRODUCTS = [
  ...ELECTRONICS.map((row) =>
    toPayload("Electronic", ["manufacturer", "model", "color"], row),
  ),
  ...CLOTHING.map((row) =>
    toPayload("Clothing", ["brand", "size", "material"], row),
  ),
];

const getDemoShopId = async () => {
  const password = await bcrypt.hash(DEMO_SHOP.password, 10);
  await pool.query(
    `INSERT INTO accounts (email, user_name, password, email_verified)
     VALUES ($1, $2, $3, TRUE)
     ON CONFLICT (email) DO NOTHING`,
    [DEMO_SHOP.email, DEMO_SHOP.user_name, password],
  );
  const result = await pool.query("SELECT id FROM accounts WHERE email = $1", [
    DEMO_SHOP.email,
  ]);
  return result.rows[0].id;
};

const seed = async () => {
  const shopId = await getDemoShopId();
  const existing = await pool.query(
    "SELECT product_name FROM products WHERE product_shop = $1",
    [shopId],
  );
  const existingNames = new Set(existing.rows.map((row) => row.product_name));
  const missing = PRODUCTS.filter((p) => !existingNames.has(p.product_name));

  const categories = await pool.query(
    "SELECT id, category_slug FROM categories",
  );
  const categoryIds = new Map(
    categories.rows.map((row) => [row.category_slug, row.id]),
  );

  // Products seeded before categories existed
  for (const product of PRODUCTS) {
    await pool.query(
      `UPDATE products SET product_category_id = $1
       WHERE product_shop = $2 AND product_name = $3
         AND product_category_id IS NULL`,
      [categoryIds.get(product.category_slug), shopId, product.product_name],
    );
  }

  for (const product of missing) {
    await ProductFactory.createProduct(product.product_type, {
      ...product,
      product_category_id: categoryIds.get(product.category_slug),
      product_shop: shopId,
    });
  }

  console.log(
    `Seeded ${missing.length} products, skipped ${PRODUCTS.length - missing.length}.`,
  );
  console.log(`Demo shop: ${DEMO_SHOP.email} / ${DEMO_SHOP.password}`);
};

// exit() is needed: the connection monitor keeps a timer running
seed()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("Seed failed:", error.message);
    process.exit(1);
  });
