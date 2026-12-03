import { describe, expect, it, beforeEach } from "vitest";
import {
  SAME_BROWSER_MESSAGE,
  captureInboundAuthUrl,
  completeInboundAuth,
  hasAuthParams,
  isMissingVerifierError,
  parseAuthCallbackUrl,
  resetInboundAuthCaptureForTests,
  shouldRedirectHomeToOverview,
  urlErrorMessage,
} from "./auth-callback";

beforeEach(() => {
  resetInboundAuthCaptureForTests();
});

describe("parseAuthCallbackUrl", () => {
  it("reads a PKCE code", () => {
    const parsed = parseAuthCallbackUrl("https://governance-os.onrender.com/auth/callback?code=abc123");
    expect(parsed.code).toBe("abc123");
    expect(parsed.tokenHash).toBeNull();
    expect(hasAuthParams(parsed.href)).toBe(true);
  });

  it("reads token_hash and type", () => {
    const parsed = parseAuthCallbackUrl("https://example.com/auth/callback?token_hash=deadbeef&type=magiclink");
    expect(parsed.tokenHash).toBe("deadbeef");
    expect(parsed.type).toBe("magiclink");
  });

  it("reads implicit hash tokens", () => {
    const parsed = parseAuthCallbackUrl("https://example.com/auth/callback#access_token=tok&refresh_token=ref&token_type=bearer");
    expect(parsed.accessToken).toBe("tok");
    expect(parsed.refreshToken).toBe("ref");
  });

  it("explains an expired one-time token", () => {
    const parsed = parseAuthCallbackUrl(
      "https://example.com/auth/callback?error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired",
    );
    expect(parsed.errorMessage).toMatch(/expired or was already used/);
  });
});

describe("shouldRedirectHomeToOverview", () => {
  it("redirects only the real home path", () => {
    expect(shouldRedirectHomeToOverview("/")).toBe(true);
    expect(shouldRedirectHomeToOverview("")).toBe(true);
    expect(shouldRedirectHomeToOverview("/auth/callback")).toBe(false);
    expect(shouldRedirectHomeToOverview("/signin")).toBe(false);
    expect(shouldRedirectHomeToOverview("/overview")).toBe(false);
  });
});

describe("captureInboundAuthUrl", () => {
  it("keeps the first href even if the address bar later changes", () => {
    expect(captureInboundAuthUrl("https://example.com/auth/callback?code=one")).toContain("code=one");
    expect(captureInboundAuthUrl("https://example.com/overview")).toContain("code=one");
  });
});

describe("urlErrorMessage and verifier detection", () => {
  it("detects a missing PKCE verifier", () => {
    expect(isMissingVerifierError("invalid request: both auth code and code verifier should be non-empty")).toBe(true);
    expect(isMissingVerifierError("PKCE flow state not found")).toBe(true);
  });

  it("returns the same-browser sentence for verifier errors", () => {
    expect(urlErrorMessage(null, "flow state not found")).toBe(SAME_BROWSER_MESSAGE);
  });
});

describe("completeInboundAuth", () => {
  it("uses token_hash when present", async () => {
    const calls: string[] = [];
    const result = await completeInboundAuth(
      {
        getSession: async () => ({ data: { session: null } }),
        exchangeCodeForSession: async () => {
          calls.push("code");
          return { data: { session: null }, error: { message: "no" } };
        },
        verifyOtp: async ({ token_hash, type }) => {
          calls.push(`otp:${token_hash}:${type}`);
          return { data: { session: { id: "s" } }, error: null };
        },
        setSession: async () => {
          calls.push("set");
          return { data: { session: null }, error: null };
        },
      },
      "https://example.com/auth/callback?token_hash=abc&type=magiclink",
    );
    expect(result).toEqual({ ok: true });
    expect(calls).toEqual(["otp:abc:magiclink"]);
  });

  it("exchanges a PKCE code and explains a missing verifier", async () => {
    const result = await completeInboundAuth(
      {
        getSession: async () => ({ data: { session: null } }),
        exchangeCodeForSession: async (url) => {
          expect(url).toContain("code=xyz");
          return { data: { session: null }, error: { message: "invalid flow state, no valid code verifier" } };
        },
        verifyOtp: async () => ({ data: { session: null }, error: null }),
        setSession: async () => ({ data: { session: null }, error: null }),
      },
      "https://example.com/auth/callback?code=xyz",
    );
    expect(result).toEqual({ ok: false, message: SAME_BROWSER_MESSAGE });
  });

  it("sets a session from implicit hash tokens", async () => {
    const result = await completeInboundAuth(
      {
        getSession: async () => ({ data: { session: null } }),
        exchangeCodeForSession: async () => ({ data: { session: null }, error: null }),
        verifyOtp: async () => ({ data: { session: null }, error: null }),
        setSession: async (tokens) => {
          expect(tokens.access_token).toBe("a");
          expect(tokens.refresh_token).toBe("b");
          return { data: { session: { id: "s" } }, error: null };
        },
      },
      "https://example.com/auth/callback#access_token=a&refresh_token=b",
    );
    expect(result).toEqual({ ok: true });
  });

  it("skips when the URL has no auth params", async () => {
    const result = await completeInboundAuth(
      {
        getSession: async () => ({ data: { session: null } }),
        exchangeCodeForSession: async () => ({ data: { session: null }, error: null }),
        verifyOtp: async () => ({ data: { session: null }, error: null }),
        setSession: async () => ({ data: { session: null }, error: null }),
      },
      "https://example.com/overview",
    );
    expect(result).toEqual({ ok: true, skipped: true });
  });
});
