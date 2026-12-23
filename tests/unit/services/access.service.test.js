"use strict";

jest.mock("../../../src/dbs/init.postgres", () => ({
  pool: { query: jest.fn() },
}));
jest.mock("../../../src/services/mail.service", () => ({
  sendVerifyEmail: jest.fn(),
}));
jest.mock("../../../src/services/key-token.service", () => ({}));
jest.mock("bcrypt", () => ({ hash: jest.fn().mockResolvedValue("hashed") }));

const { pool } = require("../../../src/dbs/init.postgres");
const MailService = require("../../../src/services/mail.service");
const AccessService = require("../../../src/services/access.service");

const INPUT = {
  email: "seller@test.local",
  password: "secret123",
  user_name: "Thạch Store",
};

// Answers each query by its SQL, so tests do not depend on the call order
const mockDb = ({ emailRows = [], nameRows = [], insertError } = {}) => {
  pool.query.mockReset();
  pool.query.mockImplementation(async (sql, params) => {
    if (sql.includes("INSERT INTO accounts")) {
      if (insertError) throw insertError;
      const [email, user_name] = params;
      return { rows: [{ id: "7", email, user_name, email_verified: false }] };
    }
    if (sql.includes("LOWER(user_name)")) return { rows: nameRows };
    return { rows: emailRows };
  });
};

const insertCall = () =>
  pool.query.mock.calls.find(([sql]) => sql.includes("INSERT INTO accounts"));

const uniqueViolation = (constraint) =>
  Object.assign(new Error("duplicate key"), { code: "23505", constraint });

beforeEach(() => mockDb());

describe("AccessService.checkUserName", () => {
  test("reports a free name as available", async () => {
    await expect(
      AccessService.checkUserName({ user_name: "Thạch Store" }),
    ).resolves.toEqual({ user_name: "Thạch Store", available: true });
  });

  test("reports a used name as not available", async () => {
    mockDb({ nameRows: [{}] });
    await expect(
      AccessService.checkUserName({ user_name: "Thạch Store" }),
    ).resolves.toMatchObject({ available: false });
  });

  test("normalizes spaces and unicode before the lookup", async () => {
    await AccessService.checkUserName({
      user_name: `  ${"Thạch".normalize("NFD")}   Store `,
    });
    expect(pool.query.mock.calls[0][1]).toEqual(["Thạch Store"]);
  });

  test.each([
    ["missing", undefined],
    ["blank", "   "],
    ["an array", ["abc", "def"]],
    ["too short", "ab"],
    ["too long", "a".repeat(51)],
    ["with invalid characters", "<script>"],
  ])("rejects a name that is %s", async (_label, user_name) => {
    await expect(
      AccessService.checkUserName({ user_name }),
    ).rejects.toMatchObject({ status: 400 });
    expect(pool.query).not.toHaveBeenCalled();
  });
});

describe("AccessService.signUp", () => {
  test("saves the name the user chose", async () => {
    const result = await AccessService.signUp(INPUT);
    expect(insertCall()[1].slice(0, 2)).toEqual([INPUT.email, "Thạch Store"]);
    expect(result.account.user_name).toBe("Thạch Store");
    expect(MailService.sendVerifyEmail).toHaveBeenCalledTimes(1);
  });

  test("rejects a missing name", async () => {
    await expect(
      AccessService.signUp({ ...INPUT, user_name: undefined }),
    ).rejects.toMatchObject({ status: 400 });
    expect(insertCall()).toBeUndefined();
  });

  test("rejects a used name with 409", async () => {
    mockDb({ nameRows: [{}] });
    await expect(AccessService.signUp(INPUT)).rejects.toMatchObject({
      status: 409,
    });
    expect(insertCall()).toBeUndefined();
  });

  test.each([
    ["accounts_user_name_key", 409],
    ["accounts_email_key", 400],
  ])("maps a race on %s to %i", async (constraint, status) => {
    mockDb({ insertError: uniqueViolation(constraint) });
    await expect(AccessService.signUp(INPUT)).rejects.toMatchObject({ status });
    expect(MailService.sendVerifyEmail).not.toHaveBeenCalled();
  });

  test("passes other database errors through", async () => {
    const insertError = new Error("connection lost");
    mockDb({ insertError });
    await expect(AccessService.signUp(INPUT)).rejects.toBe(insertError);
  });
});
