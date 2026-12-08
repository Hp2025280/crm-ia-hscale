import "server-only";

import type { Db } from "@/lib/db/admin";
import { getOrCreateConversation, isOptedOut, recordIntegrationError } from "@/lib/leads/records";
import { ProviderError, providerSend } from "@/lib/sms/provider";
import { isWithinQuietHoursWindow } from "@/lib/sms/time-windows";
import { loadTenantContext } from "@/lib/tenant/settings";

/**
 * THE ONLY WAY TO SEND AN SMS TO A LEAD.
 *
 * Right before sending it re-checks, in order: tenant active, opt-out, AI switch, human
 * control, SMS consent, quiet hours, frequency limit and duplicates. A refused send is still recorded
 * (status "blocked" + reason) so the panel can show why nothing went out.
 *
 * Purposes
 *   automated     — cadence and welcome texts. Subject to every rule, including quiet hours,
 *                   and only for leads with recorded SMS consent or who texted us first.
 *   ai_reply      — the AI answering a lead who just wrote. Blocked when the AI is off or a
 *                   human has the conversation.
 *   human         — a staff member typing in the panel.
 *   transactional — triggered by a staff action or required by compliance (appointment
 *                   confirmation, opt-out confirmation). Not blocked by human control.
 */

export type SendPurpose = "automated" | "ai_reply" | "human" | "transactional";

export type BlockReason =
  | "tenant_inactive"
  | "opted_out"
  | "ai_disabled"
  | "human_control"
  | "no_consent"
  | "quiet_hours"
  | "rate_limit"
  | "no_sender_number";

export type SendInput = {
  tenantId: string;
  leadId: string;
  body: string;
  purpose: SendPurpose;
  /** Same key = same message. A second call with the same key never sends again. */
  dedupKey: string;
  templateKey?: string;
  senderUserId?: string;
  /** Only for the confirmation sent right after an opt-out (CTIA allows one). */
  allowAfterOptOut?: boolean;
  now?: Date;
};

export type SendResult =
  | { status: "sent"; messageId: string; providerSid: string }
  | { status: "blocked"; messageId: string; reason: BlockReason }
  | { status: "duplicate"; messageId: string }
  | { status: "failed"; messageId: string; error: string };

/** Max automated messages per lead in a rolling 24h window. */
export const AUTOMATED_DAILY_LIMIT = 3;

export async function sendSms(db: Db, input: SendInput): Promise<SendResult> {
  const now = input.now ?? new Date();
  const tenant = await loadTenantContext(db, input.tenantId);

  const leadQuery = await db
    .from("leads")
    .select("id, phone, timezone")
    .eq("tenant_id", input.tenantId)
    .eq("id", input.leadId)
    .single();
  if (leadQuery.error) throw leadQuery.error;
  const lead = leadQuery.data;

  const conversation = await getOrCreateConversation(db, input.tenantId, input.leadId);

  const numberQuery = await db
    .from("phone_numbers")
    .select("e164, twilio_messaging_service_sid")
    .eq("tenant_id", input.tenantId)
    .eq("is_active", true)
    .order("created_at")
    .limit(1)
    .maybeSingle();
  if (numberQuery.error) throw numberQuery.error;
  const sender = numberQuery.data;

  const reason = await findBlockReason(db, {
    input,
    now,
    tenantActive: tenant.status === "active",
    aiEnabled: tenant.aiEnabled,
    conversationState: conversation.state,
    leadPhone: lead.phone,
    leadTimezone: lead.timezone ?? tenant.timezone,
    quietHours: tenant.settings.quiet_hours,
    hasSender: sender !== null,
  });

  const senderType =
    input.purpose === "ai_reply" ? "ai" : input.purpose === "human" ? "human" : "system";

  const row = await db
    .from("messages")
    .insert({
      tenant_id: input.tenantId,
      conversation_id: conversation.id,
      lead_id: input.leadId,
      direction: "outbound",
      sender_type: senderType,
      sender_user_id: input.senderUserId ?? null,
      body: input.body,
      template_key: input.templateKey ?? null,
      // A blocked row still needs a valid "from"; the lead's own number is a harmless placeholder.
      from_e164: sender?.e164 ?? lead.phone,
      to_e164: lead.phone,
      dedup_key: input.dedupKey,
      status: reason ? "blocked" : "sending",
      blocked_reason: reason,
    })
    .select("id")
    .single();

  if (row.error) {
    if (row.error.code === "23505") {
      const existing = await db
        .from("messages")
        .select("id")
        .eq("tenant_id", input.tenantId)
        .eq("dedup_key", input.dedupKey)
        .single();
      if (existing.error) throw existing.error;
      return { status: "duplicate", messageId: existing.data.id };
    }
    throw row.error;
  }
  const messageId = row.data.id;

  if (reason || !sender) {
    return { status: "blocked", messageId, reason: reason ?? "no_sender_number" };
  }

  try {
    const sent = await providerSend({
      from: sender.e164,
      to: lead.phone,
      body: input.body,
      messagingServiceSid: sender.twilio_messaging_service_sid,
    });
    await db
      .from("messages")
      .update({
        status: sent.status,
        twilio_sid: sent.sid,
        num_segments: sent.numSegments,
        sent_at: now.toISOString(),
      })
      .eq("tenant_id", input.tenantId)
      .eq("id", messageId);
    await touchAfterSend(db, input.tenantId, input.leadId, conversation.id, now);
    return { status: "sent", messageId, providerSid: sent.sid };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown provider error";
    const code = error instanceof ProviderError ? error.code : null;
    await db
      .from("messages")
      .update({ status: "failed", error_code: code, error_message: message })
      .eq("tenant_id", input.tenantId)
      .eq("id", messageId);
    await recordIntegrationError(db, {
      tenantId: input.tenantId,
      leadId: input.leadId,
      provider: "twilio",
      operation: "send_sms",
      message,
      errorCode: code,
      context: { message_id: messageId },
    });
    return { status: "failed", messageId, error: message };
  }
}

async function findBlockReason(
  db: Db,
  ctx: {
    input: SendInput;
    now: Date;
    tenantActive: boolean;
    aiEnabled: boolean;
    conversationState: string;
    leadPhone: string;
    leadTimezone: string;
    quietHours: { start: string; end: string };
    hasSender: boolean;
  },
): Promise<BlockReason | null> {
  const { input } = ctx;
  if (!ctx.tenantActive) return "tenant_inactive";

  if (!input.allowAfterOptOut) {
    if (ctx.conversationState === "opted_out") return "opted_out";
    if (await isOptedOut(db, input.tenantId, ctx.leadPhone)) return "opted_out";
  }

  if (input.purpose === "ai_reply" && !ctx.aiEnabled) return "ai_disabled";
  if (
    (input.purpose === "ai_reply" || input.purpose === "automated") &&
    ctx.conversationState === "human_control"
  ) {
    return "human_control";
  }

  if (input.purpose === "automated") {
    if (!(await mayTextAutomatically(db, input.tenantId, input.leadId))) return "no_consent";
    if (!isWithinQuietHoursWindow(ctx.now, ctx.leadTimezone, ctx.quietHours)) return "quiet_hours";

    const since = new Date(ctx.now.getTime() - 24 * 60 * 60_000).toISOString();
    const { count, error } = await db
      .from("messages")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", input.tenantId)
      .eq("lead_id", input.leadId)
      .eq("direction", "outbound")
      .eq("sender_type", "system")
      .not("status", "in", "(blocked,failed)")
      .gte("created_at", since);
    if (error) throw error;
    if ((count ?? 0) >= AUTOMATED_DAILY_LIMIT) return "rate_limit";
  }

  if (!ctx.hasSender) return "no_sender_number";
  return null;
}

/**
 * Automated texts need prior consent: a consent record (form checkbox) or the lead texting
 * us first. A lead from a site form without the checkbox gets calls only until then.
 */
async function mayTextAutomatically(db: Db, tenantId: string, leadId: string): Promise<boolean> {
  const consent = await db
    .from("consents")
    .select("id", { count: "exact", head: true })
    .eq("tenant_id", tenantId)
    .eq("lead_id", leadId);
  if (consent.error) throw consent.error;
  if ((consent.count ?? 0) > 0) return true;

  const inbound = await db
    .from("messages")
    .select("id", { count: "exact", head: true })
    .eq("tenant_id", tenantId)
    .eq("lead_id", leadId)
    .eq("direction", "inbound");
  if (inbound.error) throw inbound.error;
  return (inbound.count ?? 0) > 0;
}

async function touchAfterSend(
  db: Db,
  tenantId: string,
  leadId: string,
  conversationId: string,
  now: Date,
): Promise<void> {
  const at = now.toISOString();
  await db
    .from("leads")
    .update({ last_outbound_at: at })
    .eq("tenant_id", tenantId)
    .eq("id", leadId);
  await db
    .from("conversations")
    .update({ last_message_at: at })
    .eq("tenant_id", tenantId)
    .eq("id", conversationId);
}
