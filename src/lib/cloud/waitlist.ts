import { getSupabase } from "./client";

export async function joinWaitlist(email: string, source = "pro"): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error("Cloud is not configured");
  const { error } = await sb.rpc("join_waitlist", { p_email: email.trim(), p_source: source });
  if (error) throw error;
}
