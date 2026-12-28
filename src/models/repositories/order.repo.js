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

// Pass userId or shopId: it limits the result to that account's orders
const findOrders = async ({
  userId,
  shopId,
  orderId,
  status,
  limit = 1,
  offset = 0,
}) => {
  const values = [];
  const conditions = [];
  const addCondition = (column, value) => {
    if (value === undefined) return;
    values.push(value);
    conditions.push(`${column} = $${values.length}`);
  };
  addCondition("o.order_user_id", userId);
  addCondition("o.order_shop_id", shopId);
  addCondition("o.id", orderId);
  addCondition("o.order_status", status);
  values.push(limit, offset);

  const orders = await pool.query(
    `SELECT o.id, o.order_shop_id, shop.user_name AS shop_name,
            o.order_user_id, buyer.user_name AS buyer_name,
            o.order_status, o.payment_status,
            o.order_checkout, o.order_shipping, o.order_payment,
            o.created_at, o.updated_at
     FROM orders o
     JOIN accounts shop ON shop.id = o.order_shop_id
     JOIN accounts buyer ON buyer.id = o.order_user_id
     WHERE ${conditions.join(" AND ")}
     ORDER BY o.created_at DESC, o.id DESC
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values,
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

// Holds the order until the transaction ends, so two status changes cannot
// both start from the same status
const lockOrder = async (client, orderId) => {
  const result = await client.query(
    `SELECT id, order_user_id, order_shop_id, order_status, payment_status,
            order_checkout, order_payment
     FROM orders
     WHERE id = $1
     FOR UPDATE`,
    [orderId],
  );
  return result.rows[0] || null;
};

const updateOrderStatus = async (
  client,
  { orderId, orderStatus, paymentStatus },
) => {
  await client.query(
    `UPDATE orders
     SET order_status = $2, payment_status = $3, updated_at = NOW()
     WHERE id = $1`,
    [orderId, orderStatus, paymentStatus],
  );
};

// Sorted by product: every transaction must lock products in the same order
const findOrderItemQuantities = async (client, orderId) => {
  const result = await client.query(
    `SELECT product_id, SUM(quantity)::int AS quantity
     FROM order_items
     WHERE order_id = $1
     GROUP BY product_id
     ORDER BY product_id`,
    [orderId],
  );
  return result.rows;
};

module.exports = {
  createOrder,
  createOrderItems,
  findOrders,
  lockOrder,
  updateOrderStatus,
  findOrderItemQuantities,
};
