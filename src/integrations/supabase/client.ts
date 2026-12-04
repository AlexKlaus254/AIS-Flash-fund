/**
 * Supabase browser client. Only the service layer (src/services) should import this.
 * Created lazily so modules can be imported (tests, SSR) without env vars set.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./types";

export type { Database };
export type Db = SupabaseClient<Database>;

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

let client: Db | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(url && key);
}

export function getSupabase(): Db {
  if (client) return client;
  if (!url || !key) {
    throw new Error(
      "Supabase is not configured: set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env.local",
    );
  }
  // Sessions live in the browser only; on the server this client is anonymous and shared.
  const browser = typeof window !== "undefined";
  client = createClient<Database>(url, key, {
    auth: {
      flowType: "pkce",
      persistSession: browser,
      autoRefreshToken: browser,
      detectSessionInUrl: browser,
    },
  });
  return client;
}
