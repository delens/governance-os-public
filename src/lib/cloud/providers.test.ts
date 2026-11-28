import { describe, expect, it } from "vitest";
import { friendlyAuthError } from "./providers";

describe("friendlyAuthError", () => {
  it("explains the email rate limit", () => {
    expect(friendlyAuthError({ code: "over_email_send_rate_limit", message: "email rate limit exceeded", status: 429 })).toMatch(/wait about an hour/);
  });
  it("explains a provider that is not enabled", () => {
    expect(friendlyAuthError({ code: "validation_failed", message: "provider is not enabled" })).toMatch(/not switched on/);
  });
  it("falls back to the server message", () => {
    expect(friendlyAuthError({ message: "Boom" })).toBe("Boom");
  });
});
