import type { Provider } from "@supabase/supabase-js";
import { SAME_BROWSER_MESSAGE } from "./auth-callback";
import { supabaseAnonKey, supabaseUrl } from "./config";

export type SocialProvider = Extract<Provider, "google" | "github" | "azure">;

export const SOCIAL_PROVIDERS: { id: SocialProvider; label: string }[] = [
  { id: "google", label: "Google" },
  { id: "github", label: "GitHub" },
  { id: "azure", label: "Microsoft" },
];

export type AuthProviders = {
  /** Reached the auth server and read its settings. */
  reachable: boolean;
  email: boolean;
  social: Record<SocialProvider, boolean>;
};

const NONE: AuthProviders = { reachable: false, email: false, social: { google: false, github: false, azure: false } };

let cached: Promise<AuthProviders> | null = null;

/**
 * Asks the auth server which sign-in methods are switched on, so the sign-in page only
 * offers methods that can actually work. Public endpoint, anon key only.
 */
export function loadAuthProviders(): Promise<AuthProviders> {
  if (!supabaseUrl || !supabaseAnonKey) return Promise.resolve(NONE);
  cached ??= fetch(`${supabaseUrl}/auth/v1/settings`, { headers: { apikey: supabaseAnonKey } })
    .then(async (res) => {
      if (!res.ok) return NONE;
      const body = (await res.json()) as { external?: Record<string, boolean>; disable_signup?: boolean };
      const ext = body.external ?? {};
      return {
        reachable: true,
        email: Boolean(ext["email"]),
        social: { google: Boolean(ext["google"]), github: Boolean(ext["github"]), azure: Boolean(ext["azure"]) },
      } satisfies AuthProviders;
    })
    .catch(() => {
      cached = null;
      return NONE;
    });
  return cached;
}

/** Turns auth server errors into a sentence a person can act on. */
export function friendlyAuthError(error: { message?: string | undefined; status?: number | undefined; code?: string | undefined } | null | undefined): string {
  if (!error) return "Something went wrong. Please try again.";
  const code = error.code ?? "";
  const msg = error.message ?? "";
  if (code === "over_email_send_rate_limit" || error.status === 429 || /rate limit/i.test(msg)) {
    return "Too many sign-in emails were sent in a short time. Please wait about an hour, or use Google, GitHub or Microsoft instead.";
  }
  if (code === "otp_expired" || /invalid or has expired|one-time token not found/i.test(msg)) {
    return "This sign-in link or code has expired or was already used. Request a new one and open the link in the same browser where you asked for it.";
  }
  if (/code verifier|flow state/i.test(msg)) {
    return SAME_BROWSER_MESSAGE;
  }
  if (code === "validation_failed" || /provider is not enabled|unsupported provider/i.test(msg)) {
    return "This sign-in method is not switched on yet. Please use another method.";
  }
  if (/invalid.*(otp|token|code)|token.*invalid|otp.*invalid/i.test(msg)) {
    return "That code is not valid. Check the 6-digit code in the email, or request a new link.";
  }
  if (code === "email_address_invalid" || /invalid/i.test(msg) && /email/i.test(msg)) {
    return "That email address was not accepted. Check it for typos.";
  }
  if (code === "email_address_not_authorized") {
    return "Email sign-in is not available for this address yet. Please use Google, GitHub or Microsoft.";
  }
  if (code === "signup_disabled") return "New sign-ups are currently closed.";
  if (/failed to fetch|network/i.test(msg)) return "Could not reach the sign-in service. Check your connection and try again.";
  return msg || "Something went wrong. Please try again.";
}
