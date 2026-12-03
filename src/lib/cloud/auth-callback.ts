/** URL parsing and session completion for the sign-in callback (magic link, PKCE, hash). */

export const SAME_BROWSER_MESSAGE =
  "Open the link in the same browser where you requested it. If you asked for the link on your computer, open the email on that computer — not in a phone mail app. Then request a new link.";

const OTP_TYPES = new Set(["magiclink", "email", "recovery", "invite", "signup", "email_change"]);

export type OtpType = "magiclink" | "email" | "recovery" | "invite" | "signup" | "email_change";

export type ParsedAuthUrl = {
  href: string;
  code: string | null;
  tokenHash: string | null;
  type: OtpType;
  accessToken: string | null;
  refreshToken: string | null;
  errorMessage: string | null;
};

export function hasAuthParams(href: string): boolean {
  const parsed = parseAuthCallbackUrl(href);
  return Boolean(
    parsed.code || parsed.tokenHash || parsed.accessToken || parsed.errorMessage,
  );
}

export function parseAuthCallbackUrl(href: string): ParsedAuthUrl {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return {
      href, code: null, tokenHash: null, type: "magiclink",
      accessToken: null, refreshToken: null, errorMessage: null,
    };
  }
  const q = url.searchParams;
  const h = new URLSearchParams(url.hash.replace(/^#/, ""));
  const rawType = (q.get("type") ?? h.get("type") ?? "magiclink").toLowerCase();
  const type: OtpType = OTP_TYPES.has(rawType) ? (rawType as OtpType) : "magiclink";
  return {
    href,
    code: q.get("code") ?? h.get("code"),
    tokenHash: q.get("token_hash") ?? h.get("token_hash"),
    type,
    accessToken: h.get("access_token"),
    refreshToken: h.get("refresh_token"),
    errorMessage: urlErrorMessage(
      q.get("error_code") ?? h.get("error_code") ?? q.get("error") ?? h.get("error"),
      q.get("error_description") ?? h.get("error_description"),
    ),
  };
}

export function urlErrorMessage(code: string | null, desc: string | null): string | null {
  if (!code && !desc) return null;
  if (code === "otp_expired" || /invalid or has expired|one-time token not found/i.test(desc ?? "")) {
    return "This sign-in link has expired or was already used. Request a new one and open it in the same browser where you asked for it.";
  }
  if (isMissingVerifierError(desc ?? "")) return SAME_BROWSER_MESSAGE;
  const cleaned = desc?.replace(/\+/g, " ").trim();
  return cleaned || "This sign-in link could not be used. Request a new one.";
}

export function isMissingVerifierError(message: string): boolean {
  return /code verifier|flow state/i.test(message);
}

/** In the static SPA, index.html is served for every path. Only bounce "/" to the demo. */
export function shouldRedirectHomeToOverview(browserPathname: string): boolean {
  const path = browserPathname.replace(/\/+$/, "") || "/";
  return path === "/";
}

let capturedHref: string | null = null;

export function captureInboundAuthUrl(href?: string): string | null {
  if (capturedHref === null) {
    capturedHref = href ?? (typeof window !== "undefined" ? window.location.href : "");
  }
  return hasAuthParams(capturedHref) ? capturedHref : null;
}

export function resetInboundAuthCaptureForTests(): void {
  capturedHref = null;
  pendingComplete = null;
}

export type AuthAdapter = {
  getSession: () => Promise<{ data: { session: unknown | null } }>;
  exchangeCodeForSession: (url: string) => Promise<{ data: { session: unknown | null }; error: { message: string } | null }>;
  verifyOtp: (args: { token_hash: string; type: OtpType }) => Promise<{ data: { session: unknown | null }; error: { message: string } | null }>;
  setSession: (tokens: { access_token: string; refresh_token: string }) => Promise<{ data: { session: unknown | null }; error: { message: string } | null }>;
};

export type CompleteAuthResult =
  | { ok: true; skipped?: boolean }
  | { ok: false; message: string };

let pendingComplete: Promise<CompleteAuthResult> | null = null;

export function completeInboundAuthOnce(sb: AuthAdapter, href?: string): Promise<CompleteAuthResult> {
  pendingComplete ??= completeInboundAuth(sb, href ?? captureInboundAuthUrl() ?? "");
  return pendingComplete;
}

export async function completeInboundAuth(sb: AuthAdapter, href: string): Promise<CompleteAuthResult> {
  const parsed = parseAuthCallbackUrl(href || (typeof window !== "undefined" ? window.location.href : ""));
  if (parsed.errorMessage) return { ok: false, message: parsed.errorMessage };

  const existing = await sb.getSession();
  if (existing.data.session) return { ok: true };

  if (parsed.tokenHash) {
    const { data, error } = await sb.verifyOtp({ token_hash: parsed.tokenHash, type: parsed.type });
    if (data.session) return { ok: true };
    if (error) return { ok: false, message: messageForExchangeError(error.message) };
  }

  if (parsed.accessToken && parsed.refreshToken) {
    const { data, error } = await sb.setSession({
      access_token: parsed.accessToken,
      refresh_token: parsed.refreshToken,
    });
    if (data.session) return { ok: true };
    if (error) return { ok: false, message: messageForExchangeError(error.message) };
  }

  if (parsed.code) {
    const { data, error } = await sb.exchangeCodeForSession(parsed.href);
    if (data.session) return { ok: true };
    const again = await sb.getSession();
    if (again.data.session) return { ok: true };
    if (error) return { ok: false, message: messageForExchangeError(error.message) };
  }

  if (!parsed.code && !parsed.tokenHash && !parsed.accessToken) {
    return { ok: true, skipped: true };
  }
  return { ok: false, message: "No sign-in was found in this link. Please request a new one." };
}

export function messageForExchangeError(message: string): string {
  if (isMissingVerifierError(message)) return SAME_BROWSER_MESSAGE;
  return urlErrorMessage("exchange", message) ?? message ?? "This sign-in link could not be used. Request a new one.";
}
