"use strict";
const { pool } = require("../../dbs/init.postgres");

const getOrCreateCartId = async (userId) => {
  const uid = String(userId);

  const active = await pool.query(
    `SELECT id FROM cart WHERE cart_userid = $1 AND cart_state = 'active' LIMIT 1`,
    [uid],
  );
  if (active.rows[0]) return active.rows[0].id;

  const reactivated = await pool.query(
    `UPDATE cart
     SET cart_state = 'active', updated_at = NOW()
     WHERE cart_userid = $1
     RETURNING id`,
    [uid],
  );
  if (reactivated.rows[0]) return reactivated.rows[0].id;

  const inserted = await pool.query(
    `INSERT INTO cart (cart_userid, cart_state)
     VALUES ($1, 'active')
     RETURNING id`,
    [uid],
  );
  return inserted.rows[0].id;
};

const updateUserCartQuantity = async ({ userId, product = {} }) => {
  const { product_id, quantity, old_quantity } = product;

  const deltaQuantity = quantity - old_quantity;

  const cartId = await getOrCreateCartId(userId);

  // Not an upsert: its INSERT part would break CHECK (quantity > 0) when the
  // delta is negative, before ON CONFLICT is reached
  const updated = await pool.query(
    `UPDATE cart_items
     SET quantity = quantity + $3, updated_at = NOW()
     WHERE cart_id = $1 AND product_id = $2 AND quantity + $3 > 0
     RETURNING *`,
    [cartId, product_id, deltaQuantity],
  );
  if (updated.rows[0]) return updated.rows[0];

  // Either nothing would be left, or the product is not in the cart (null)
  const deleted = await pool.query(
    `DELETE FROM cart_items
     WHERE cart_id = $1 AND product_id = $2 AND quantity + $3 <= 0
     RETURNING *`,
    [cartId, product_id, deltaQuantity],
  );
  return deleted.rows[0] ? { ...deleted.rows[0], quantity: 0 } : null;
};

const deleteUserCartItem = async ({ userId, productId }) => {
  const cartId = await getOrCreateCartId(userId);

  const result = await pool.query(
    `DELETE FROM cart_items
     WHERE cart_id = $1 AND product_id = $2
     RETURNING *;`,
    [cartId, productId],
  );

  return result.rows[0] || null;
};

const clearUserCart = async (userId) => {
  const cartId = await getOrCreateCartId(userId);

  const result = await pool.query(
    `DELETE FROM cart_items WHERE cart_id = $1 RETURNING *;`,
    [cartId],
  );

  return result.rows;
};

const findActiveCartByIdAndUser = async ({ cartId, userId }) => {
  const result = await pool.query(
    `SELECT id, cart_userid, cart_state
     FROM cart
     WHERE id = $1 AND cart_userid = $2 AND cart_state = 'active'`,
    [cartId, String(userId)],
  );
  return result.rows[0] || null;
};

const getCartItemsByProductIds = async ({ cartId, productIds }) => {
  if (!productIds.length) return [];

  const result = await pool.query(
    `SELECT product_id, quantity
     FROM cart_items
     WHERE cart_id = $1 AND product_id = ANY($2::uuid[])`,
    [cartId, productIds],
  );
  return result.rows;
};

const deleteCartItemsByProductIds = async (client, { cartId, productIds }) => {
  if (!productIds.length) return [];

  const result = await client.query(
    `DELETE FROM cart_items
     WHERE cart_id = $1 AND product_id = ANY($2::uuid[])
     RETURNING *`,
    [cartId, productIds],
  );
  return result.rows;
};

const markCartCompletedIfEmpty = async (client, cartId) => {
  const remaining = await client.query(
    `SELECT 1 FROM cart_items WHERE cart_id = $1 LIMIT 1`,
    [cartId],
  );
  if (remaining.rows.length) return null;

  const result = await client.query(
    `UPDATE cart
     SET cart_state = 'completed', updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [cartId],
  );
  return result.rows[0] || null;
};

module.exports = {
  getOrCreateCartId,
  updateUserCartQuantity,
  deleteUserCartItem,
  clearUserCart,
  findActiveCartByIdAndUser,
  getCartItemsByProductIds,
  deleteCartItemsByProductIds,
  markCartCompletedIfEmpty,
};
