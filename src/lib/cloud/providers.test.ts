import { describe, expect, it } from "vitest";
import { SAME_BROWSER_MESSAGE } from "./auth-callback";
import { friendlyAuthError } from "./providers";

describe("friendlyAuthError", () => {
  it("explains the email rate limit", () => {
    expect(friendlyAuthError({ code: "over_email_send_rate_limit", message: "email rate limit exceeded", status: 429 })).toMatch(/wait about an hour/);
  });
  it("explains a provider that is not enabled", () => {
    expect(friendlyAuthError({ code: "validation_failed", message: "provider is not enabled" })).toMatch(/not switched on/);
  });
  it("explains an expired or already used magic link or code", () => {
    expect(friendlyAuthError({ code: "otp_expired", message: "Email link is invalid or has expired" })).toMatch(/link or code has expired or was already used/);
  });
  it("explains a missing PKCE verifier", () => {
    expect(friendlyAuthError({ message: "invalid flow state, no valid code verifier" })).toBe(SAME_BROWSER_MESSAGE);
  });
  it("explains an invalid email OTP code", () => {
    expect(friendlyAuthError({ message: "Token has expired or is invalid" })).toMatch(/code is not valid/);
  });
  it("falls back to the server message", () => {
    expect(friendlyAuthError({ message: "Boom" })).toBe("Boom");
  });
});
