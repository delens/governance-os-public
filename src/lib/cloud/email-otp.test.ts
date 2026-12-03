import { describe, expect, it } from "vitest";
import {
  EMAIL_OTP_LENGTH,
  isCompleteEmailOtp,
  normalizeEmailOtp,
  verifyEmailOtpCode,
  type EmailOtpAuth,
} from "./email-otp";

describe("email OTP helpers", () => {
  it("keeps a 6-digit length", () => {
    expect(EMAIL_OTP_LENGTH).toBe(6);
  });
  it("strips spaces and other punctuation from a pasted code", () => {
    expect(normalizeEmailOtp("12 34 56")).toBe("123456");
    expect(normalizeEmailOtp("123-456")).toBe("123456");
  });
  it("accepts a complete 6-digit code", () => {
    expect(isCompleteEmailOtp("123456")).toBe(true);
    expect(isCompleteEmailOtp("123 456")).toBe(true);
  });
  it("rejects a short or non-numeric value", () => {
    expect(isCompleteEmailOtp("12345")).toBe(false);
    expect(isCompleteEmailOtp("1234567")).toBe(false);
    expect(isCompleteEmailOtp("abcdef")).toBe(false);
    expect(isCompleteEmailOtp("")).toBe(false);
  });
  it("tries signup if the email type is rejected", async () => {
    const types: string[] = [];
    const auth: EmailOtpAuth = {
      verifyOtp: async ({ type, token }) => {
        types.push(type);
        expect(token).toBe("123456");
        if (type === "signup") return { error: null };
        return { error: { message: "Token has expired or is invalid" } };
      },
    };
    await expect(verifyEmailOtpCode(auth, "user@example.com", "123 456")).resolves.toEqual({ ok: true });
    expect(types).toEqual(["email", "signup"]);
  });
  it("returns the last error when no type accepts the code", async () => {
    const auth: EmailOtpAuth = {
      verifyOtp: async ({ type }) => ({ error: { message: `bad:${type}` } }),
    };
    const result = await verifyEmailOtpCode(auth, "user@example.com", "123456");
    expect(result).toEqual({ ok: false, error: { message: "bad:magiclink" } });
  });
  it("does not call the auth server when the code is incomplete", async () => {
    const auth: EmailOtpAuth = {
      verifyOtp: async () => { throw new Error("should not be called"); },
    };
    const result = await verifyEmailOtpCode(auth, "user@example.com", "12");
    expect(result.ok).toBe(false);
  });
});
