"use strict";

jest.mock("../../../src/dbs/init.postgres", () => ({
  pool: { query: jest.fn() },
}));

const { pool } = require("../../../src/dbs/init.postgres");
const cartController = require("../../../src/controllers/cart.controller");
const CartService = require("../../../src/services/cart.service");
const {
  BadRequestError,
  NotFoundError,
} = require("../../../src/core/error.response");

const PRODUCT_ID = "22222222-2222-2222-2222-222222222222";
const PRODUCT = { is_published: true, is_draft: false, product_quantity: 10 };

const update = (product) =>
  CartService.updateCartQuantity({
    userId: 7,
    product: { product_id: PRODUCT_ID, ...product },
  });
const mockRows = (...results) =>
  results.forEach((rows) => pool.query.mockResolvedValueOnce({ rows }));

describe("CartService.updateCartQuantity", () => {
  beforeEach(() => pool.query.mockReset());

  test("decreases the quantity by the delta", async () => {
    mockRows([PRODUCT], [{ id: 1 }], [{ quantity: 2 }]);

    await expect(update({ quantity: 2, old_quantity: 5 })).resolves.toEqual({
      quantity: 2,
    });

    const [sql, params] = pool.query.mock.calls[2];
    expect(sql).toContain("UPDATE cart_items");
    expect(params).toEqual([1, PRODUCT_ID, -3]);
  });

  test("returns quantity 0 when the item is used up", async () => {
    mockRows([PRODUCT], [{ id: 1 }], [], [{ quantity: 1 }]);
    await expect(
      update({ quantity: 1, old_quantity: 5 }),
    ).resolves.toMatchObject({ quantity: 0 });
  });

  test("answers 404 when the product is not in the cart", async () => {
    mockRows([PRODUCT], [{ id: 1 }], [], []);
    await expect(
      update({ quantity: 2, old_quantity: 1 }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  test.each([
    { quantity: 1.5, old_quantity: 1 },
    { quantity: "2", old_quantity: 1 },
    { quantity: -1, old_quantity: 1 },
    { quantity: 2, old_quantity: "1" },
    { quantity: 2 },
  ])("rejects %p", async (product) => {
    await expect(update(product)).rejects.toBeInstanceOf(BadRequestError);
    expect(pool.query).not.toHaveBeenCalled();
  });
});

describe("cart controller", () => {
  test.each(["addToCart", "updateCartQuantity"])(
    "%s ignores a userId sent in the body",
    async (method) => {
      const spy = jest.spyOn(CartService, method).mockResolvedValue({});
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

      await cartController[method](
        { user: { userId: 7 }, body: { userId: 99, product: {} } },
        res,
      );

      expect(spy).toHaveBeenCalledWith({ userId: 7, product: {} });
      spy.mockRestore();
    },
  );
});
