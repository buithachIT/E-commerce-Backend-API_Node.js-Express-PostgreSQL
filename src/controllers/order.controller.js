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

  getMyOrder = async (req, res, next) => {
    OK.send(res, {
      message: "Get order success!",
      metadata: await OrderService.getOrderOfUser({
        orderId: req.params.order_id,
        userId: req.user.userId,
      }),
    });
  };

  cancelMyOrder = async (req, res, next) => {
    OK.send(res, {
      message: "Order cancelled!",
      metadata: await OrderService.cancelOrderByUser({
        orderId: req.params.order_id,
        userId: req.user.userId,
      }),
    });
  };

  getShopOrders = async (req, res, next) => {
    const { status, limit, page } = req.query;
    OK.send(res, {
      message: "Get shop orders success!",
      metadata: await OrderService.getOrdersByShop({
        shopId: req.user.userId,
        status,
        limit,
        page,
      }),
    });
  };

  updateShopOrderStatus = async (req, res, next) => {
    OK.send(res, {
      message: "Updated order status!",
      metadata: await OrderService.updateStatusByShop({
        orderId: req.params.order_id,
        shopId: req.user.userId,
        status: req.body?.status,
      }),
    });
  };
}

module.exports = new OrderController();
