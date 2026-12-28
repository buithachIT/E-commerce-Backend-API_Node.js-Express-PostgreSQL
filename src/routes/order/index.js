"use strict";

const express = require("express");
const router = express.Router();
const { asyncHandler } = require("../../helpers/async-handler");
const { authenticationV2 } = require("../../auth/auth-utils");
const orderController = require("../../controllers/order.controller");

router.use(authenticationV2);

// Shop. Keep before "/:order_id", or it would catch "/shop"
router.get("/shop", asyncHandler(orderController.getShopOrders));
router.patch(
  "/shop/:order_id/status",
  asyncHandler(orderController.updateShopOrderStatus),
);

// Buyer
router.get("", asyncHandler(orderController.getMyOrders));
router.get("/:order_id", asyncHandler(orderController.getMyOrder));
router.post("/:order_id/cancel", asyncHandler(orderController.cancelMyOrder));

module.exports = router;
