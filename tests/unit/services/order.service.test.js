"use strict";

jest.mock("uuid", () => ({ validate: (id) => id !== "not-a-uuid" }));
jest.mock("../../../src/dbs/init.postgres", () => ({ pool: {} }));
jest.mock("../../../src/helpers/async-handler", () => ({
  runInTransaction: jest.fn(async (_pool, fn) => fn("client")),
}));
jest.mock("../../../src/models/repositories/order.repo");
jest.mock("../../../src/models/repositories/inventory.repo", () => ({
  restoreStock: jest.fn(),
}));
jest.mock("../../../src/models/repositories/discount.repo", () => ({
  decrementDiscountUsage: jest.fn(),
}));

const OrderService = require("../../../src/services/order.service");
const orderRepo = require("../../../src/models/repositories/order.repo");
const {
  restoreStock,
} = require("../../../src/models/repositories/inventory.repo");
const {
  decrementDiscountUsage,
} = require("../../../src/models/repositories/discount.repo");
const {
  BadRequestError,
  ConflictRequestError,
  NotFoundError,
} = require("../../../src/core/error.response");

const BUYER = 7;
const SHOP = 24;
const STATUSES = ["pending", "confirmed", "shipped", "delivered", "cancelled"];

const mockOrder = (overrides) =>
  orderRepo.lockOrder.mockResolvedValue({
    id: "o1",
    order_user_id: BUYER,
    order_shop_id: SHOP,
    order_status: "pending",
    payment_status: "unpaid",
    order_checkout: { shop_discounts: [{ code: "SALE" }] },
    order_payment: { method: "COD" },
    ...overrides,
  });
const cancel = (userId = BUYER, orderId = "o1") =>
  OrderService.cancelOrderByUser({ orderId, userId });
const setStatus = (status, shopId = SHOP) =>
  OrderService.updateStatusByShop({ orderId: "o1", shopId, status });

beforeEach(() => {
  orderRepo.findOrders.mockResolvedValue([{ id: "o1" }]);
  orderRepo.findOrderItemQuantities.mockResolvedValue([
    { product_id: "p1", quantity: 2 },
    { product_id: "p2", quantity: 1 },
  ]);
});

describe("status flow", () => {
  const SHOP_ALLOWED = [
    "pending>confirmed",
    "pending>cancelled",
    "confirmed>shipped",
    "confirmed>cancelled",
    "shipped>delivered",
  ];
  const pairs = STATUSES.flatMap((from) => STATUSES.map((to) => [from, to]));

  test.each(pairs)("shop: %s to %s", async (from, to) => {
    mockOrder({ order_status: from });
    if (SHOP_ALLOWED.includes(`${from}>${to}`)) {
      await expect(setStatus(to)).resolves.toEqual({ id: "o1" });
      expect(orderRepo.updateOrderStatus).toHaveBeenCalledTimes(1);
    } else {
      await expect(setStatus(to)).rejects.toBeInstanceOf(ConflictRequestError);
      expect(orderRepo.updateOrderStatus).not.toHaveBeenCalled();
      expect(restoreStock).not.toHaveBeenCalled();
    }
  });

  test.each(STATUSES)("buyer cancels a %s order", async (from) => {
    mockOrder({ order_status: from });
    if (from === "pending") {
      await expect(cancel()).resolves.toEqual({ id: "o1" });
    } else {
      await expect(cancel()).rejects.toBeInstanceOf(ConflictRequestError);
    }
  });

  test.each(["paid", undefined, null])("rejects status %p", async (status) => {
    await expect(setStatus(status)).rejects.toBeInstanceOf(BadRequestError);
    expect(orderRepo.lockOrder).not.toHaveBeenCalled();
  });
});

describe("cancelling", () => {
  test("returns stock and voucher uses", async () => {
    mockOrder();
    await cancel();
    expect(restoreStock.mock.calls.map(([, item]) => item)).toEqual([
      { productId: "p1", quantity: 2 },
      { productId: "p2", quantity: 1 },
    ]);
    expect(decrementDiscountUsage).toHaveBeenCalledWith("client", {
      code: "SALE",
      shopId: SHOP,
      userId: BUYER,
    });
  });

  test("other status changes leave stock alone", async () => {
    mockOrder();
    await setStatus("confirmed");
    expect(restoreStock).not.toHaveBeenCalled();
    expect(decrementDiscountUsage).not.toHaveBeenCalled();
  });
});

describe("payment on delivery", () => {
  test.each([
    [{ method: "COD" }, "paid"],
    [{ method: "cod" }, "paid"],
    [{ method: "CARD" }, "unpaid"],
    [{}, "unpaid"],
  ])("%p becomes %s", async (order_payment, paymentStatus) => {
    mockOrder({ order_status: "shipped", order_payment });
    await setStatus("delivered");
    expect(orderRepo.updateOrderStatus.mock.calls[0][1].paymentStatus).toBe(
      paymentStatus,
    );
  });
});

describe("ownership", () => {
  test("other accounts get 404", async () => {
    mockOrder();
    await expect(cancel(99)).rejects.toBeInstanceOf(NotFoundError);
    // The shop cannot use the buyer's route, nor the buyer the shop's
    await expect(cancel(SHOP)).rejects.toBeInstanceOf(NotFoundError);
    await expect(setStatus("confirmed", BUYER)).rejects.toBeInstanceOf(
      NotFoundError,
    );
    expect(orderRepo.updateOrderStatus).not.toHaveBeenCalled();
  });

  test("missing orders and malformed ids get 404", async () => {
    orderRepo.lockOrder.mockResolvedValue(null);
    await expect(cancel()).rejects.toBeInstanceOf(NotFoundError);
    await expect(cancel(BUYER, "not-a-uuid")).rejects.toBeInstanceOf(
      NotFoundError,
    );
    await expect(
      OrderService.getOrderOfUser({ orderId: "not-a-uuid", userId: BUYER }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("getOrdersByShop", () => {
  test("filters by shop and status", async () => {
    await OrderService.getOrdersByShop({
      shopId: SHOP,
      status: "pending",
      page: "2",
      limit: "10",
    });
    expect(orderRepo.findOrders).toHaveBeenCalledWith({
      shopId: SHOP,
      status: "pending",
      limit: 10,
      offset: 10,
    });
  });

  test("rejects an unknown status", async () => {
    await expect(
      OrderService.getOrdersByShop({ shopId: SHOP, status: "lost" }),
    ).rejects.toBeInstanceOf(BadRequestError);
  });
});
