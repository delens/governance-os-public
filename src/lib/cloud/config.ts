/**
 * Public Supabase config. The anon / publishable key is designed to be in the
 * browser; row-level security is what protects data. Override with
 * VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY when you want a different project.
 * Never put a service-role key here.
 */
export const supabaseUrl =
  (import.meta.env['VITE_SUPABASE_URL'] as string | undefined)?.trim()
  || "https://ekryemmvvsbzkyrkjpmm.supabase.co";

export const supabaseAnonKey =
  (import.meta.env['VITE_SUPABASE_ANON_KEY'] as string | undefined)?.trim()
  || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVrcnllbW12dnNiemt5cmtqcG1tIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4NzMzMDgsImV4cCI6MjExMTQ0OTMwOH0.Vj4JfBDEVTWFIWZtXyekd-0xmAadCXudnDDUGTFNvQg";

/** Placeholder only — not a real Stripe price. Replace once a test-mode price exists. */
export const STRIPE_PRICE_PLACEHOLDER = "price_placeholder_pro_monthly";

/** Optional Payment Link URL (test mode). Leave empty until a test-mode link is created. */
export const stripePaymentLink =
  (import.meta.env['VITE_STRIPE_PAYMENT_LINK'] as string | undefined)?.trim() || "";
