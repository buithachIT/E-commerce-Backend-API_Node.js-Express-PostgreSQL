"use strict";

jest.mock("../../../src/configs/mail", () => ({ createMailTransporter: jest.fn() }));

const MailService = require("../../../src/services/mail.service");
const { createMailTransporter } = require("../../../src/configs/mail");

const ENV_KEYS = [
  "MAIL_FROM",
  "SMTP_USER",
  "APP_URL",
  "PORT",
  "FRONTEND_URL",
];
const TO = "buyer@test.local";
const TOKEN = "raw-token-123";

describe.each([
  {
    method: "sendVerifyEmail",
    subject: "Verify your email",
    path: "/v1/api/shop/verify-email",
    page: "/verify-email",
    linkExpiry: "This link expires in 24 hours.",
    expiry: "This token expires in 24 hours.",
    htmlBody: `{"token":"${TOKEN}"}`,
  },
  {
    method: "sendResetPasswordEmail",
    subject: "Reset your password",
    path: "/v1/api/shop/reset-password",
    page: "/reset-password",
    linkExpiry: "This link expires in 1 hour.",
    expiry: "This token expires in 1 hour.",
    htmlBody: `{"token":"${TOKEN}","newPassword":"your-new-password"}`,
  },
])("MailService.$method", ({ method, subject, path, page, expiry, linkExpiry, htmlBody }) => {
  const originalEnv = {};
  let sendMail;
  let logSpy;

  const send = () => MailService[method]({ to: TO, token: TOKEN });
  const sentMessage = () => sendMail.mock.calls[0][0];
  const expectLink = (appUrl) => {
    const { text, html } = sentMessage();
    expect(text).toContain(`POST ${appUrl}${path}`);
    expect(html).toContain(`POST ${appUrl}${path}`);
  };

  beforeEach(() => {
    for (const key of ENV_KEYS) {
      originalEnv[key] = process.env[key];
      delete process.env[key];
    }
    sendMail = jest.fn().mockResolvedValue({ messageId: "msg-1" });
    createMailTransporter.mockReset();
    createMailTransporter.mockReturnValue({ sendMail });
    logSpy = jest.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    for (const key of ENV_KEYS) {
      if (originalEnv[key] === undefined) delete process.env[key];
      else process.env[key] = originalEnv[key];
    }
    logSpy.mockRestore();
  });

  describe("when SMTP is not configured", () => {
    beforeEach(() => {
      createMailTransporter.mockReturnValue(null);
    });

    test("resolves with a mocked result without sending", async () => {
      await expect(send()).resolves.toEqual({ mocked: true });
      expect(sendMail).not.toHaveBeenCalled();
    });

    test("logs the recipient, subject and token instead", async () => {
      await send();

      expect(logSpy).toHaveBeenCalledWith(
        expect.stringContaining("SMTP not configured"),
      );
      expect(logSpy).toHaveBeenCalledWith({
        to: TO,
        subject,
        text: expect.stringContaining(`Token: ${TOKEN}`),
      });
    });
  });

  describe("when SMTP is configured", () => {
    test("sends one message and returns the transporter result", async () => {
      await expect(send()).resolves.toEqual({ messageId: "msg-1" });

      expect(sendMail).toHaveBeenCalledTimes(1);
      expect(sentMessage()).toEqual({
        from: "noreply@localhost",
        to: TO,
        subject,
        text: expect.any(String),
        html: expect.any(String),
      });
      expect(logSpy).not.toHaveBeenCalled();
    });

    test("puts the token, request body and expiry in the message", async () => {
      await send();
      const { text, html } = sentMessage();

      expect(text).toContain(`Token: ${TOKEN}`);
      expect(text).toContain(expiry);
      expect(html).toContain(`<code>${TOKEN}</code>`);
      expect(html).toContain(htmlBody);
      expect(html).toContain(expiry);
    });
  });

  describe("from address", () => {
    test("prefers MAIL_FROM over SMTP_USER", async () => {
      process.env.MAIL_FROM = "shop@test.local";
      process.env.SMTP_USER = "smtp@test.local";

      await send();

      expect(sentMessage().from).toBe("shop@test.local");
    });

    test.each([
      ["unset", undefined],
      ["empty", ""],
    ])("falls back to SMTP_USER when MAIL_FROM is %s", async (_, mailFrom) => {
      if (mailFrom !== undefined) process.env.MAIL_FROM = mailFrom;
      process.env.SMTP_USER = "smtp@test.local";

      await send();

      expect(sentMessage().from).toBe("smtp@test.local");
    });

    test("falls back to noreply@localhost when neither is set", async () => {
      await send();

      expect(sentMessage().from).toBe("noreply@localhost");
    });
  });

  describe("app URL", () => {
    test("uses APP_URL over PORT", async () => {
      process.env.APP_URL = "https://shop.test.local";
      process.env.PORT = "4000";

      await send();

      expectLink("https://shop.test.local");
    });

    test("falls back to localhost on PORT", async () => {
      process.env.PORT = "4000";

      await send();

      expectLink("http://localhost:4000");
    });

    test("falls back to port 3055 when PORT is unset", async () => {
      await send();

      expectLink("http://localhost:3055");
    });
  });

  describe("frontend link", () => {
    test.each(["https://shop.test.local", "https://shop.test.local/"])(
      "sends a clickable link when FRONTEND_URL is %s",
      async (frontendUrl) => {
        process.env.FRONTEND_URL = frontendUrl;

        await send();

        const link = `https://shop.test.local${page}?token=${TOKEN}`;
        const { text, html } = sentMessage();
        expect(text).toContain(link);
        expect(text).toContain(linkExpiry);
        expect(html).toContain(`<a href="${link}">`);
        expect(html).toContain(linkExpiry);
        expect(`${text}${html}`).not.toContain("POST ");
      },
    );

    test("explains the API call when FRONTEND_URL is blank", async () => {
      process.env.FRONTEND_URL = " ";

      await send();

      expectLink("http://localhost:3055");
      expect(sentMessage().html).not.toContain("<a href");
    });
  });

  describe("errors", () => {
    test("rejects with the error from sendMail", async () => {
      const error = new Error("connection refused");
      sendMail.mockRejectedValue(error);

      await expect(send()).rejects.toBe(error);
    });

    test("turns a synchronous sendMail throw into a rejection", async () => {
      const error = new Error("invalid message");
      sendMail.mockImplementation(() => {
        throw error;
      });

      await expect(send()).rejects.toBe(error);
    });

    test("rejects when the transporter cannot be created", async () => {
      const error = new Error("bad transport options");
      createMailTransporter.mockImplementation(() => {
        throw error;
      });

      await expect(send()).rejects.toBe(error);
      expect(sendMail).not.toHaveBeenCalled();
    });
  });
});
