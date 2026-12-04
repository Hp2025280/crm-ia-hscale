import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { serverEnv } from "@/lib/env";
import type { Database } from "@/lib/db/types";

export type Db = SupabaseClient<Database>;

/**
 * Supabase client with the secret key. BYPASSES RLS.
 *
 * Use only in webhooks, Inngest jobs and agent tools, where the tenant was
 * already resolved deterministically by the server. Every query made with this
 * client MUST filter by tenant_id explicitly.
 */
export function createSupabaseAdminClient(): Db {
  const env = serverEnv();
  return createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
