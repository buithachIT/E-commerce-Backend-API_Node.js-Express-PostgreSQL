"use strict";

jest.mock("../../../src/dbs/init.postgres", () => ({
  pool: { query: jest.fn() },
}));

const { pool } = require("../../../src/dbs/init.postgres");
const DiscountService = require("../../../src/services/discount.service");
const { BadRequestError } = require("../../../src/core/error.response");

const create = () =>
  DiscountService.generateDiscountCode({
    code: "SALE10",
    shopId: 24,
    name: "Sale",
    type: "fixed_amount",
    value: 10,
    start_date: "2020-01-01",
    end_date: "2099-01-01",
  });

describe("DiscountService.generateDiscountCode", () => {
  beforeEach(() => pool.query.mockReset());

  test("looks for the code in the same shop only", async () => {
    pool.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 1 }] });

    await expect(create()).resolves.toEqual({ id: 1 });
    expect(pool.query.mock.calls[0][1]).toEqual(["SALE10", 24]);
  });

  test.each([true, false])(
    "rejects a code the shop already has (active: %p)",
    async (discount_is_active) => {
      pool.query.mockResolvedValueOnce({ rows: [{ discount_is_active }] });
      await expect(create()).rejects.toBeInstanceOf(BadRequestError);
      expect(pool.query).toHaveBeenCalledTimes(1);
    },
  );

  test("answers 400 when a concurrent request takes the code", async () => {
    pool.query
      .mockResolvedValueOnce({ rows: [] })
      .mockRejectedValueOnce(Object.assign(new Error(), { code: "23505" }));
    await expect(create()).rejects.toBeInstanceOf(BadRequestError);
  });

  test("passes other database errors through", async () => {
    const error = new Error("connection lost");
    pool.query
      .mockResolvedValueOnce({ rows: [] })
      .mockRejectedValueOnce(error);
    await expect(create()).rejects.toBe(error);
  });
});
