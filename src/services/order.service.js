"use strict";

const { findOrdersByUser } = require("../models/repositories/order.repo");

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;
const MAX_PAGE = 1000000;

const toIntInRange = (value, fallback, max) =>
  Math.min(Math.max(parseInt(value, 10) || fallback, 1), max);

class OrderService {
  static async getOrdersByUser({ userId, limit, page }) {
    const safeLimit = toIntInRange(limit, DEFAULT_LIMIT, MAX_LIMIT);
    const safePage = toIntInRange(page, 1, MAX_PAGE);
    return findOrdersByUser({
      userId,
      limit: safeLimit,
      offset: (safePage - 1) * safeLimit,
    });
  }
}

module.exports = OrderService;
