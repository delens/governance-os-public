/** 6-digit email one-time code shown in the sign-in message as a fallback to the link. */

export const EMAIL_OTP_LENGTH = 6;

export const EMAIL_OTP_TYPES = ["email", "signup", "magiclink"] as const;

export type EmailOtpType = (typeof EMAIL_OTP_TYPES)[number];

export type EmailOtpAuth = {
  verifyOtp: (args: { email: string; token: string; type: EmailOtpType }) => Promise<{
    error: {
      message?: string | undefined;
      code?: string | undefined;
      status?: number | undefined;
    } | null;
  }>;
};

export function normalizeEmailOtp(raw: string): string {
  return raw.replace(/\D/g, "");
}

export function isCompleteEmailOtp(raw: string): boolean {
  return new RegExp(`^\\d{${EMAIL_OTP_LENGTH}}$`).test(normalizeEmailOtp(raw));
}

/**
 * A first-time message uses the signup template; later messages use the magic-link
 * template. Try the types GoTrue accepts for an email code until one succeeds.
 */
export async function verifyEmailOtpCode(auth: EmailOtpAuth, email: string, token: string) {
  const normalized = normalizeEmailOtp(token);
  let lastError: {
    message?: string | undefined;
    code?: string | undefined;
    status?: number | undefined;
  } = {
    message: "Enter the 6-digit code from the email.",
  };
  if (!isCompleteEmailOtp(normalized)) return { ok: false as const, error: lastError };
  for (const type of EMAIL_OTP_TYPES) {
    const { error } = await auth.verifyOtp({ email, token: normalized, type });
    if (!error) return { ok: true as const };
    lastError = error;
  }
  return { ok: false as const, error: lastError };
}
