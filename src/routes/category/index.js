"use strict";

const express = require("express");
const router = express.Router();
const { asyncHandler } = require("../../helpers/async-handler");
const categoryController = require("../../controllers/category.controller");

router.get("", asyncHandler(categoryController.getAllCategories));

module.exports = router;
