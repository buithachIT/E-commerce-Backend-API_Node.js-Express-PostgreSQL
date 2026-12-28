"use strict";

const { pool } = require("../../dbs/init.postgres");

const createOrder = async (
  client,
  {
    userId,
    shopId,
    cartId,
    orderCheckout,
    orderShipping = {},
    orderPayment = {},
    orderStatus = "pending",
    paymentStatus = "unpaid",
  },
) => {
  const result = await client.query(
    `INSERT INTO orders (
       order_user_id,
       order_shop_id,
       order_cart_id,
       order_checkout,
       order_shipping,
       order_payment,
       order_status,
       payment_status
     ) VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6::jsonb, $7, $8)
     RETURNING *`,
    [
      Number(userId),
      Number(shopId),
      cartId ? Number(cartId) : null,
      JSON.stringify(orderCheckout ?? {}),
      JSON.stringify(orderShipping ?? {}),
      JSON.stringify(orderPayment ?? {}),
      orderStatus,
      paymentStatus,
    ],
  );
  return result.rows[0];
};

const createOrderItems = async (client, orderId, items = []) => {
  if (!items.length) return [];

  const created = [];
  for (const item of items) {
    const productId = item.productId || item.product_id;
    const quantity = Number(item.quantity);
    const productPrice = Number(item.price ?? item.product_price);
    const totalPrice = Number(
      item.totalPrice ?? item.total_price ?? productPrice * quantity,
    );
    const productName = item.product_name || item.productName;

    const result = await client.query(
      `INSERT INTO order_items (
         order_id,
         product_id,
         product_name,
         product_price,
         quantity,
         total_price
       ) VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [orderId, productId, productName, productPrice, quantity, totalPrice],
    );
    created.push(result.rows[0]);
  }
  return created;
};

const findOrdersByUser = async ({ userId, limit, offset }) => {
  const orders = await pool.query(
    `SELECT o.id, o.order_shop_id, a.user_name AS shop_name,
            o.order_status, o.payment_status,
            o.order_checkout, o.order_shipping, o.order_payment, o.created_at
     FROM orders o
     JOIN accounts a ON a.id = o.order_shop_id
     WHERE o.order_user_id = $1
     ORDER BY o.created_at DESC, o.id DESC
     LIMIT $2 OFFSET $3`,
    [userId, limit, offset],
  );
  if (!orders.rows.length) return [];

  // Name and price are the values at purchase time; only the photo is current
  const items = await pool.query(
    `SELECT oi.order_id, oi.product_id, oi.product_name, oi.product_price,
            oi.quantity, oi.total_price, p.product_thumb
     FROM order_items oi
     JOIN products p ON p.id = oi.product_id
     WHERE oi.order_id = ANY($1::uuid[])
     ORDER BY oi.created_at, oi.id`,
    [orders.rows.map((order) => order.id)],
  );

  const itemsByOrder = new Map(orders.rows.map((order) => [order.id, []]));
  for (const { order_id, ...item } of items.rows) {
    itemsByOrder.get(order_id).push(item);
  }
  return orders.rows.map((order) => ({
    ...order,
    items: itemsByOrder.get(order.id),
  }));
};

module.exports = {
  createOrder,
  createOrderItems,
  findOrdersByUser,
};
