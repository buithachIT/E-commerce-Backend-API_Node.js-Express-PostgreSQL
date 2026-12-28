"use strict";

const { validate: isUuid } = require("uuid");
const {
  BadRequestError,
  ConflictRequestError,
  NotFoundError,
} = require("../core/error.response");
const { pool } = require("../dbs/init.postgres");
const { runInTransaction } = require("../helpers/async-handler");
const {
  ORDER_STATUS,
  SHOP_TRANSITIONS,
  BUYER_TRANSITIONS,
  PAYMENT_STATUS,
  CASH_ON_DELIVERY,
} = require("../constants/order.constant");
const {
  findOrders,
  lockOrder,
  updateOrderStatus,
  findOrderItemQuantities,
} = require("../models/repositories/order.repo");
const { restoreStock } = require("../models/repositories/inventory.repo");
const {
  decrementDiscountUsage,
} = require("../models/repositories/discount.repo");

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;
const MAX_PAGE = 1000000;

const toIntInRange = (value, fallback, max) =>
  Math.min(Math.max(parseInt(value, 10) || fallback, 1), max);

const toPaging = ({ limit, page }) => {
  const safeLimit = toIntInRange(limit, DEFAULT_LIMIT, MAX_LIMIT);
  const safePage = toIntInRange(page, 1, MAX_PAGE);
  return { limit: safeLimit, offset: (safePage - 1) * safeLimit };
};

const validateStatus = (status) => {
  if (!Object.values(ORDER_STATUS).includes(status)) {
    throw new BadRequestError("Invalid order status!");
  }
};

const isCashOnDelivery = (order) =>
  String(order.order_payment?.method).toUpperCase() === CASH_ON_DELIVERY;

class OrderService {
  static async getOrdersByUser({ userId, limit, page }) {
    return findOrders({ userId, ...toPaging({ limit, page }) });
  }

  static async getOrdersByShop({ shopId, status, limit, page }) {
    if (status !== undefined) validateStatus(status);
    return findOrders({ shopId, status, ...toPaging({ limit, page }) });
  }

  static async getOrderOfUser({ orderId, userId }) {
    return this.#getOrder({ orderId, userId });
  }

  static async cancelOrderByUser({ orderId, userId }) {
    await this.#changeStatus({
      orderId,
      isOwner: (order) => Number(order.order_user_id) === Number(userId),
      transitions: BUYER_TRANSITIONS,
      nextStatus: ORDER_STATUS.CANCELLED,
    });
    return this.#getOrder({ orderId, userId });
  }

  static async updateStatusByShop({ orderId, shopId, status }) {
    validateStatus(status);
    await this.#changeStatus({
      orderId,
      isOwner: (order) => Number(order.order_shop_id) === Number(shopId),
      transitions: SHOP_TRANSITIONS,
      nextStatus: status,
    });
    return this.#getOrder({ orderId, shopId });
  }

  static async #getOrder({ orderId, userId, shopId }) {
    // Postgres raises an error for an id that is not a UUID
    const [order] = isUuid(orderId)
      ? await findOrders({ orderId, userId, shopId })
      : [];
    if (!order) throw new NotFoundError("Order not found!");
    return order;
  }

  static async #changeStatus({ orderId, isOwner, transitions, nextStatus }) {
    if (!isUuid(orderId)) throw new NotFoundError("Order not found!");

    await runInTransaction(pool, async (client) => {
      const order = await lockOrder(client, orderId);
      // Same answer for "missing" and "not yours", so ids cannot be probed
      if (!order || !isOwner(order)) {
        throw new NotFoundError("Order not found!");
      }

      const allowed = transitions[order.order_status] || [];
      if (!allowed.includes(nextStatus)) {
        throw new ConflictRequestError(
          `Cannot change order from ${order.order_status} to ${nextStatus}!`,
        );
      }

      if (nextStatus === ORDER_STATUS.CANCELLED) {
        await this.#restoreStockAndDiscounts(client, order);
      }

      const isPaidNow =
        nextStatus === ORDER_STATUS.DELIVERED && isCashOnDelivery(order);
      await updateOrderStatus(client, {
        orderId,
        orderStatus: nextStatus,
        paymentStatus: isPaidNow ? PAYMENT_STATUS.PAID : order.payment_status,
      });
    });
  }

  static async #restoreStockAndDiscounts(client, order) {
    const items = await findOrderItemQuantities(client, order.id);
    for (const item of items) {
      await restoreStock(client, {
        productId: item.product_id,
        quantity: item.quantity,
      });
    }

    for (const { code } of order.order_checkout?.shop_discounts || []) {
      await decrementDiscountUsage(client, {
        code,
        shopId: order.order_shop_id,
        userId: order.order_user_id,
      });
    }
  }
}

module.exports = OrderService;
