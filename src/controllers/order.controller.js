"use strict";

const { OK } = require("../core/success.response");
const OrderService = require("../services/order.service");

class OrderController {
  getMyOrders = async (req, res, next) => {
    const { limit, page } = req.query;
    OK.send(res, {
      message: "Get orders success!",
      metadata: await OrderService.getOrdersByUser({
        userId: req.user.userId,
        limit,
        page,
      }),
    });
  };
}

module.exports = new OrderController();
