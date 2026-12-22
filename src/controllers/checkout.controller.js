"use strict";

const { OK } = require("../core/success.response");
const CheckoutService = require("../services/checkout.service");

class CheckoutController {
  /**
   * POST /checkout/review
   * Chỉ xem trước tiền — không trừ kho / không tạo order.
   * userId lấy từ req.user (middleware authenticationV2), không lấy từ body.
   */
  checkoutReview = async (req, res, next) => {
    OK.send(res, {
      message: "Checkout review success!",
      metadata: await CheckoutService.checkoutReviewOrder({
        ...req.body, // cartId, shop_order_ids
        userId: req.user.userId,
      }),
    });
  };

  /**
   * POST /checkout/order
   * Đặt hàng thật: review lại → TX trừ kho + INSERT orders/items + dọn cart.
   * Body thêm: user_address, user_payment (lưu JSONB snapshot).
   */
  orderByUser = async (req, res, next) => {
    OK.send(res, {
      message: "Order created successfully!",
      metadata: await CheckoutService.orderByUser({
        ...req.body,
        userId: req.user.userId,
      }),
    });
  };
}

module.exports = new CheckoutController();
