"use strict";

const express = require("express");
const router = express.Router();
const { asyncHandler } = require("../../helpers/async-handler");
const { authenticationV2 } = require("../../auth/auth-utils");
const orderController = require("../../controllers/order.controller");

router.use(authenticationV2);

router.get("", asyncHandler(orderController.getMyOrders));

module.exports = router;
