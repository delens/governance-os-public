import { stripePaymentLink, STRIPE_PRICE_PLACEHOLDER } from "./config";

/** Open a Stripe Payment Link in test mode, tagging it with the signed-in user. */
export function startProCheckout(input: { userId: string; email?: string | null }): { ok: true } | { ok: false; reason: string } {
  if (!stripePaymentLink) {
    return {
      ok: false,
      reason: `Checkout is not connected yet. The price id ${STRIPE_PRICE_PLACEHOLDER} is a placeholder — set a test-mode Payment Link in VITE_STRIPE_PAYMENT_LINK when you have one.`,
    };
  }
  const url = new URL(stripePaymentLink);
  url.searchParams.set("client_reference_id", input.userId);
  if (input.email) url.searchParams.set("prefilled_email", input.email);
  window.location.assign(url.toString());
  return { ok: true };
}
