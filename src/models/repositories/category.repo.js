"use strict";

const { pool } = require("../../dbs/init.postgres");

const CATEGORY_COLUMNS = "id, category_name, category_slug, category_thumb";

const findAllCategories = async () => {
  const result = await pool.query(
    `SELECT ${CATEGORY_COLUMNS} FROM categories ORDER BY sort_order, id`,
  );
  return result.rows;
};

const findCategoryBySlug = async (slug) => {
  const result = await pool.query(
    `SELECT ${CATEGORY_COLUMNS} FROM categories WHERE category_slug = $1`,
    [slug],
  );
  return result.rows[0] || null;
};

const findCategoryById = async (id) => {
  const result = await pool.query(
    `SELECT ${CATEGORY_COLUMNS} FROM categories WHERE id = $1`,
    [id],
  );
  return result.rows[0] || null;
};

module.exports = {
  findAllCategories,
  findCategoryBySlug,
  findCategoryById,
};
