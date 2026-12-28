"use strict";

const mockClient = { query: jest.fn() };
jest.mock("../../../src/dbs/init.postgres", () => ({
  pool: { query: jest.fn() },
}));
jest.mock("../../../src/helpers/async-handler", () => ({
  runInTransaction: jest.fn(async (_pool, fn) => fn(mockClient)),
}));

// uuid ships ES modules only, which Jest cannot parse without a transform
jest.mock("uuid", () => ({
  v7: jest.fn(),
  validate: jest.fn((id) => id !== "not-a-uuid"),
}));

const { pool } = require("../../../src/dbs/init.postgres");
const { ProductFactory } = require("../../../src/services/product.service");
const productController = require("../../../src/controllers/product.controller");
const { NotFoundError } = require("../../../src/core/error.response");

const PRODUCT_ID = "22222222-2222-2222-2222-222222222222";

describe("ProductFactory.updateProduct", () => {
  test.each(["Electronic", "Clothing"])(
    "%s: another shop cannot update the product",
    async (type) => {
      mockClient.query.mockResolvedValueOnce({ rows: [] });

      await expect(
        ProductFactory.updateProduct(type, PRODUCT_ID, {
          product_shop: 99,
          product_name: "Stolen",
          product_attributes: { color: "red", brand: "x" },
        }),
      ).rejects.toBeInstanceOf(NotFoundError);

      // Only the ownership check ran, nothing was written
      expect(mockClient.query).toHaveBeenCalledTimes(1);
      expect(mockClient.query.mock.calls[0][1]).toEqual([PRODUCT_ID, 99]);
    },
  );

  test("never writes id or product_shop", async () => {
    mockClient.query
      .mockResolvedValueOnce({ rows: [{ id: PRODUCT_ID }] })
      .mockResolvedValueOnce({ rows: [{ id: PRODUCT_ID }] });

    await ProductFactory.updateProduct("Electronic", PRODUCT_ID, {
      id: "other-id",
      product_shop: 24,
      product_price: 50,
    });

    const [sql, params] = mockClient.query.mock.calls[1];
    expect(sql).toContain("SET product_price = $1, updated_at");
    expect(sql).toContain("WHERE id = $2 AND product_shop = $3");
    expect(params).toEqual([50, PRODUCT_ID, 24]);
  });

  test("sets the inventory stock together with the quantity", async () => {
    mockClient.query.mockResolvedValue({ rows: [{ id: PRODUCT_ID }] });

    await ProductFactory.updateProduct("Clothing", PRODUCT_ID, {
      product_shop: 24,
      product_quantity: 50,
    });

    const call = mockClient.query.mock.calls.find(([sql]) =>
      sql.includes("UPDATE inventories"),
    );
    expect(call[1]).toEqual([50, PRODUCT_ID]);
    mockClient.query.mockReset();
  });

  test.each([-1, 1.5, "5", null])(
    "rejects product_quantity %p",
    async (product_quantity) => {
      mockClient.query.mockResolvedValueOnce({ rows: [{ id: PRODUCT_ID }] });
      await expect(
        ProductFactory.updateProduct("Clothing", PRODUCT_ID, {
          product_shop: 24,
          product_quantity,
        }),
      ).rejects.toThrow("product_quantity must be a non-negative integer!");
      expect(mockClient.query).toHaveBeenCalledTimes(1);
    },
  );

  test("keeps the product fields when only attributes change", async () => {
    mockClient.query
      .mockResolvedValueOnce({ rows: [{ id: PRODUCT_ID, product_name: "TV" }] })
      .mockResolvedValueOnce({ rows: [{ color: "red" }] });

    const result = await ProductFactory.updateProduct("Electronic", PRODUCT_ID, {
      product_shop: 24,
      product_attributes: { color: "red" },
    });

    expect(result).toEqual({
      id: PRODUCT_ID,
      product_name: "TV",
      product_attributes: { color: "red" },
    });
  });
});

describe("GET /product/find-all", () => {
  test("reads paging from the query string and returns product ids", async () => {
    pool.query.mockResolvedValueOnce({ rows: [] });
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    await productController.findAllProduct(
      { params: {}, query: { limit: "2", page: "3" } },
      res,
    );

    const [sql, params] = pool.query.mock.calls[0];
    expect(sql).toContain("SELECT p.id, p.product_name");
    expect(params).toEqual([2, 4]);
  });
});

describe("product categories", () => {
  test("filters find-all by category slug", async () => {
    pool.query
      .mockResolvedValueOnce({ rows: [{ id: 5, category_slug: "shoes" }] })
      .mockResolvedValueOnce({ rows: [] });

    await ProductFactory.findAllProducts({ category: "shoes", limit: 10 });

    const [sql, params] = pool.query.mock.calls[1];
    expect(sql).toContain("p.product_category_id = $1");
    expect(params).toEqual([5, 10, 0]);
  });

  test.each(["unknown", ["shoes", "men"]])(
    "find-all rejects category %p with 404",
    async (category) => {
      pool.query.mockResolvedValue({ rows: [] });
      await expect(
        ProductFactory.findAllProducts({ category }),
      ).rejects.toBeInstanceOf(NotFoundError);
    },
  );

  test.each([999, "5", 1.5, 0, 99999999999])(
    "createProduct rejects category id %p before writing",
    async (product_category_id) => {
      pool.query.mockResolvedValue({ rows: [] });
      await expect(
        ProductFactory.createProduct("Clothing", {
          product_category_id,
          product_attributes: {},
        }),
      ).rejects.toThrow("Invalid product category!");
      expect(mockClient.query).not.toHaveBeenCalled();
    },
  );
});

describe("ProductFactory.getProductDetail", () => {
  test("public detail only finds published products", async () => {
    pool.query.mockResolvedValueOnce({ rows: [{ id: PRODUCT_ID }] });
    await ProductFactory.getProductDetail({ product_id: PRODUCT_ID });

    const [sql, params] = pool.query.mock.calls[0];
    expect(sql).toContain("p.is_published = TRUE");
    expect(params).toEqual([PRODUCT_ID]);
  });

  test("shop detail only finds the shop's own products", async () => {
    pool.query.mockResolvedValueOnce({ rows: [] });
    await expect(
      ProductFactory.getProductDetail({
        product_id: PRODUCT_ID,
        product_shop: 24,
      }),
    ).rejects.toBeInstanceOf(NotFoundError);

    const [sql, params] = pool.query.mock.calls[0];
    expect(sql).toContain("p.product_shop = $2");
    expect(params).toEqual([PRODUCT_ID, 24]);
  });

  test("answers 404 for an id that is not a UUID, without a query", async () => {
    await expect(
      ProductFactory.getProductDetail({ product_id: "not-a-uuid" }),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(pool.query).not.toHaveBeenCalled();
  });
});
