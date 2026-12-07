import "server-only";

import type { Db } from "@/lib/db/admin";
import type { Database } from "@/lib/db/types";

/**
 * Lead, conversation and opt-out records. Admin client: every query filters tenant_id.
 */

type LeadInsert = Database["public"]["Tables"]["leads"]["Insert"];
export type LeadRow = Database["public"]["Tables"]["leads"]["Row"];
export type ConversationRow = Database["public"]["Tables"]["conversations"]["Row"];

type LeadFields = Omit<LeadInsert, "id" | "tenant_id" | "phone" | "created_at" | "updated_at">;

/**
 * Returns the lead for (tenant, phone), creating it when missing. Provided fields fill only
 * columns that are still empty — a later form submission never erases earlier data.
 */
export async function findOrCreateLead(
  db: Db,
  tenantId: string,
  phone: string,
  fields: LeadFields = {},
): Promise<{ lead: LeadRow; created: boolean }> {
  const inserted = await db
    .from("leads")
    .upsert(
      { tenant_id: tenantId, phone, ...fields },
      {
        onConflict: "tenant_id,phone",
        ignoreDuplicates: true,
      },
    )
    .select()
    .maybeSingle();
  if (inserted.error) throw inserted.error;
  if (inserted.data) return { lead: inserted.data, created: true };

  const existing = await db
    .from("leads")
    .select()
    .eq("tenant_id", tenantId)
    .eq("phone", phone)
    .single();
  if (existing.error) throw existing.error;

  const patch: Partial<LeadInsert> = {};
  for (const [key, value] of Object.entries(fields)) {
    const current = existing.data[key as keyof LeadRow];
    const isEmpty = current === null || current === "unknown" || current === "";
    if (value !== undefined && value !== null && value !== "" && isEmpty) {
      (patch as Record<string, unknown>)[key] = value;
    }
  }
  if (Object.keys(patch).length === 0) return { lead: existing.data, created: false };

  const updated = await db
    .from("leads")
    .update(patch)
    .eq("tenant_id", tenantId)
    .eq("id", existing.data.id)
    .select()
    .single();
  if (updated.error) throw updated.error;
  return { lead: updated.data, created: false };
}

export async function getOrCreateConversation(
  db: Db,
  tenantId: string,
  leadId: string,
): Promise<ConversationRow> {
  const inserted = await db
    .from("conversations")
    .upsert(
      { tenant_id: tenantId, lead_id: leadId },
      {
        onConflict: "tenant_id,lead_id",
        ignoreDuplicates: true,
      },
    )
    .select()
    .maybeSingle();
  if (inserted.error) throw inserted.error;
  if (inserted.data) return inserted.data;

  const existing = await db
    .from("conversations")
    .select()
    .eq("tenant_id", tenantId)
    .eq("lead_id", leadId)
    .single();
  if (existing.error) throw existing.error;
  return existing.data;
}

export async function isOptedOut(db: Db, tenantId: string, phone: string): Promise<boolean> {
  const { count, error } = await db
    .from("opt_outs")
    .select("id", { count: "exact", head: true })
    .eq("tenant_id", tenantId)
    .eq("phone", phone)
    .eq("channel", "sms")
    .is("revoked_at", null);
  if (error) throw error;
  return (count ?? 0) > 0;
}

/** Records an SMS opt-out (idempotent) and closes the conversation to automation. */
export async function recordOptOut(
  db: Db,
  args: {
    tenantId: string;
    leadId: string;
    phone: string;
    source: "stop_keyword" | "natural_language" | "manual" | "carrier";
    messageId: string | null;
  },
): Promise<void> {
  const insert = await db.from("opt_outs").insert({
    tenant_id: args.tenantId,
    phone: args.phone,
    channel: "sms",
    source: args.source,
    message_id: args.messageId,
  });
  // 23505 = already opted out (one active opt-out per phone): nothing to do.
  if (insert.error && insert.error.code !== "23505") throw insert.error;

  await setConversationState(db, args.tenantId, args.leadId, "opted_out");
  await logEvent(db, {
    tenantId: args.tenantId,
    leadId: args.leadId,
    type: "opted_out",
    actorType: "lead",
    data: { source: args.source },
  });
}

/** Lead texted START: revokes the active opt-out and returns the conversation to the AI. */
export async function recordOptIn(
  db: Db,
  args: { tenantId: string; leadId: string; phone: string },
): Promise<boolean> {
  const { data, error } = await db
    .from("opt_outs")
    .update({ revoked_at: new Date().toISOString(), revoked_source: "start_keyword" })
    .eq("tenant_id", args.tenantId)
    .eq("phone", args.phone)
    .eq("channel", "sms")
    .is("revoked_at", null)
    .select("id");
  if (error) throw error;
  if (!data || data.length === 0) return false;

  await setConversationState(db, args.tenantId, args.leadId, "ai_active", ["opted_out"]);
  await logEvent(db, {
    tenantId: args.tenantId,
    leadId: args.leadId,
    type: "opted_in",
    actorType: "lead",
  });
  return true;
}

export async function setConversationState(
  db: Db,
  tenantId: string,
  leadId: string,
  state: ConversationRow["state"],
  onlyFrom?: ConversationRow["state"][],
): Promise<void> {
  let query = db
    .from("conversations")
    .update({ state })
    .eq("tenant_id", tenantId)
    .eq("lead_id", leadId);
  if (onlyFrom) query = query.in("state", onlyFrom);
  const { error } = await query;
  if (error) throw error;
}

export async function logEvent(
  db: Db,
  args: {
    tenantId: string;
    leadId: string;
    type: string;
    actorType: "system" | "ai" | "human" | "lead";
    fromValue?: string;
    toValue?: string;
    data?: Record<string, string | number | boolean | null>;
  },
): Promise<void> {
  const { error } = await db.from("pipeline_events").insert({
    tenant_id: args.tenantId,
    lead_id: args.leadId,
    type: args.type,
    actor_type: args.actorType,
    from_value: args.fromValue ?? null,
    to_value: args.toValue ?? null,
    data: args.data ?? {},
  });
  if (error) throw error;
}

export async function recordIntegrationError(
  db: Db,
  args: {
    tenantId: string | null;
    leadId?: string | null;
    provider: "twilio" | "anthropic" | "inngest" | "supabase" | "google_ads" | "other";
    operation: string;
    message: string;
    errorCode?: string | null;
    context?: Record<string, string | number | boolean | null>;
  },
): Promise<void> {
  const { error } = await db.from("integration_errors").insert({
    tenant_id: args.tenantId,
    lead_id: args.leadId ?? null,
    provider: args.provider,
    operation: args.operation,
    message: args.message,
    error_code: args.errorCode ?? null,
    context: args.context ?? {},
  });
  if (error) throw error;
}
