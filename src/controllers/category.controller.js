"use strict";

const { OK } = require("../core/success.response");
const CategoryService = require("../services/category.service");

class CategoryController {
  getAllCategories = async (req, res, next) => {
    OK.send(res, {
      message: "Get categories success!",
      metadata: await CategoryService.getAllCategories(),
    });
  };
}

module.exports = new CategoryController();
