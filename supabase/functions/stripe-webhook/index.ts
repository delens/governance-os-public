// Stripe webhook for Governance OS.
// Do not deploy until a TEST-MODE Stripe account and webhook secret are set.
// Never use a live-mode secret. Never log the raw body or secret values.

import { createClient } from "npm:@supabase/supabase-js@2";

const WINDOW_SECONDS = 300;

function hex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function timingEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let out = 0;
  for (let i = 0; i < a.length; i++) out |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return out === 0;
}

async function verifyStripeSignature(payload: string, header: string, secret: string): Promise<boolean> {
  const parts: Record<string, string> = {};
  for (const item of header.split(",")) {
    const [k, v] = item.split("=").map((s) => s.trim());
    if (k && v) parts[k] = v;
  }
  const timestamp = parts.t;
  const signature = parts.v1;
  if (!timestamp || !signature) return false;
  const age = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (!Number.isFinite(age) || age > WINDOW_SECONDS) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signed = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${payload}`));
  return timingEqual(hex(signed), signature);
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const secret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!secret || !supabaseUrl || !serviceKey) {
    return new Response("Webhook is not configured", { status: 500 });
  }
  const payload = await req.text();
  const header = req.headers.get("stripe-signature") ?? "";
  const ok = await verifyStripeSignature(payload, header, secret);
  if (!ok) return new Response("Invalid signature", { status: 400 });

  let event: { type?: string; data?: { object?: Record<string, unknown> } };
  try {
    event = JSON.parse(payload);
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }

  const type = event.type ?? "";
  if (type !== "checkout.session.completed" && type !== "checkout.session.async_payment_succeeded") {
    return new Response(JSON.stringify({ received: true }), { headers: { "Content-Type": "application/json" } });
  }

  const session = event.data?.object ?? {};
  const paymentStatus = session.payment_status;
  if (paymentStatus && paymentStatus !== "paid") {
    return new Response(JSON.stringify({ received: true, ignored: "unpaid" }), { headers: { "Content-Type": "application/json" } });
  }

  const userId = String(session.client_reference_id ?? (session.metadata as { user_id?: string } | undefined)?.user_id ?? "");
  const customer = typeof session.customer === "string" ? session.customer : null;
  if (!userId) return new Response("Missing client_reference_id", { status: 400 });

  const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
  const { error } = await supabase.from("profiles").update({ plan: "pro", stripe_customer_id: customer }).eq("id", userId);
  if (error) return new Response("Could not update plan", { status: 500 });

  return new Response(JSON.stringify({ received: true }), { headers: { "Content-Type": "application/json" } });
});
