import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseAnonKey, supabaseUrl } from "./config";
import type { Database } from "./database.types";

let client: SupabaseClient<Database> | null | undefined;

export function isCloudConfigured(): boolean {
  return Boolean(supabaseUrl && supabaseAnonKey);
}

export function getSupabase(): SupabaseClient<Database> | null {
  if (!isCloudConfigured()) return null;
  if (client === undefined) {
    client = createClient<Database>(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: "pkce",
      },
    });
  }
  return client;
}

export function authRedirectTo(path = "/auth/callback"): string {
  if (typeof window === "undefined") return path;
  return new URL(path, window.location.origin).toString();
}
