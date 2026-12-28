"use strict";

const { BadRequestError, NotFoundError } = require("../core/error.response");
const {
  findAllCategories,
  findCategoryBySlug,
  findCategoryById,
} = require("../models/repositories/category.repo");

const PG_INTEGER_MAX = 2147483647;

class CategoryService {
  static async getAllCategories() {
    return findAllCategories();
  }

  static async getCategoryBySlug(slug) {
    const category =
      typeof slug === "string" ? await findCategoryBySlug(slug) : null;
    if (!category) throw new NotFoundError("Category not found!");
    return category;
  }

  // A product may have no category, so null and undefined are accepted
  static async validateCategoryId(id) {
    if (id === undefined || id === null) return;
    const isValidId = Number.isInteger(id) && id > 0 && id <= PG_INTEGER_MAX;
    if (!isValidId || !(await findCategoryById(id))) {
      throw new BadRequestError("Invalid product category!");
    }
  }
}

module.exports = CategoryService;
