import "server-only";

import { z } from "zod";
import { inngest } from "@/inngest/client";
import { inboundSmsReceived } from "@/inngest/events";
import type { Db } from "@/lib/db/admin";
import {
  findOrCreateLead,
  getOrCreateConversation,
  logEvent,
  recordIntegrationError,
  recordOptIn,
  recordOptOut,
} from "@/lib/leads/records";
import { exactKeyword, fromTwilioOptOutType, isNaturalLanguageOptOut } from "@/lib/sms/keywords";
import { toE164 } from "@/lib/sms/phone";
import { sendSms } from "@/lib/sms/send";
import { getTemplate, renderTemplate } from "@/lib/sms/templates";
import { loadTenantContext } from "@/lib/tenant/settings";

/**
 * Inbound SMS core, shared by the Twilio webhook and the local simulator.
 * Fast path only: record, apply compliance keywords, hand the rest to Inngest.
 */

export const inboundSmsSchema = z.object({
  MessageSid: z.string().min(10),
  From: z.string().min(1),
  To: z.string().min(1),
  Body: z.string().default(""),
  NumSegments: z.coerce.number().int().positive().optional(),
  OptOutType: z.string().optional(),
});

export type InboundSms = z.infer<typeof inboundSmsSchema>;

export type InboundResult =
  | { outcome: "unrouted" }
  | { outcome: "duplicate" }
  | { outcome: "invalid_number" }
  | {
      outcome: "recorded";
      tenantId: string;
      leadId: string;
      messageId: string;
      keyword: "stop" | "start" | "help" | "natural_opt_out" | null;
    };

export async function handleInboundSms(db: Db, sms: InboundSms): Promise<InboundResult> {
  const from = toE164(sms.From);
  const to = toE164(sms.To);
  if (!from || !to) return { outcome: "invalid_number" };

  // 1. Tenant is resolved by the number that received the SMS — never by content or the AI.
  const number = await db
    .from("phone_numbers")
    .select("tenant_id")
    .eq("e164", to)
    .eq("is_active", true)
    .maybeSingle();
  if (number.error) throw number.error;

  if (!number.data) {
    const unrouted = await db
      .from("unrouted_messages")
      .upsert(
        { from_e164: from, to_e164: to, body: sms.Body, twilio_sid: sms.MessageSid },
        { onConflict: "twilio_sid", ignoreDuplicates: true },
      );
    if (unrouted.error) throw unrouted.error;
    await recordIntegrationError(db, {
      tenantId: null,
      provider: "twilio",
      operation: "inbound_routing",
      message: "Inbound SMS to a number that is not registered",
      context: { twilio_sid: sms.MessageSid },
    });
    return { outcome: "unrouted" };
  }
  const tenantId = number.data.tenant_id;

  // 2. Lead + conversation.
  const source = await db
    .from("lead_sources")
    .select("id")
    .eq("tenant_id", tenantId)
    .eq("kind", "sms_inbound")
    .eq("is_active", true)
    .limit(1)
    .maybeSingle();
  if (source.error) throw source.error;

  const { lead, created } = await findOrCreateLead(db, tenantId, from, {
    source_id: source.data?.id ?? null,
  });
  const conversation = await getOrCreateConversation(db, tenantId, lead.id);

  // 3. Store once per MessageSid (Twilio retries must not duplicate anything).
  const inserted = await db
    .from("messages")
    .insert({
      tenant_id: tenantId,
      conversation_id: conversation.id,
      lead_id: lead.id,
      direction: "inbound",
      sender_type: "lead",
      body: sms.Body,
      from_e164: from,
      to_e164: to,
      twilio_sid: sms.MessageSid,
      status: "received",
      num_segments: sms.NumSegments ?? null,
    })
    .select("id")
    .single();
  if (inserted.error) {
    if (inserted.error.code !== "23505") throw inserted.error;
    // Twilio retry. Re-send the event in case the first attempt failed after storing the
    // message; Inngest drops it if it was already received (same event id).
    const existing = await db
      .from("messages")
      .select("id")
      .eq("tenant_id", tenantId)
      .eq("twilio_sid", sms.MessageSid)
      .single();
    if (existing.error) throw existing.error;
    await inngest.send(
      inboundSmsReceived.create(
        { tenantId, leadId: lead.id, conversationId: conversation.id, messageId: existing.data.id },
        { id: `inbound-${existing.data.id}` },
      ),
    );
    return { outcome: "duplicate" };
  }
  const messageId = inserted.data.id;

  const at = new Date().toISOString();
  await db
    .from("leads")
    .update({ last_inbound_at: at })
    .eq("tenant_id", tenantId)
    .eq("id", lead.id);
  await db
    .from("conversations")
    .update({ last_message_at: at })
    .eq("tenant_id", tenantId)
    .eq("id", conversation.id);
  if (created) {
    await logEvent(db, {
      tenantId,
      leadId: lead.id,
      type: "lead_created",
      actorType: "lead",
      data: { channel: "sms" },
    });
  }

  // 4. Compliance keywords, before anything else (and before any AI).
  const keyword = fromTwilioOptOutType(sms.OptOutType) ?? exactKeyword(sms.Body);
  const recorded = (k: Extract<InboundResult, { outcome: "recorded" }>["keyword"]) =>
    ({ outcome: "recorded", tenantId, leadId: lead.id, messageId, keyword: k }) as const;

  if (keyword === "stop") {
    // Twilio (Advanced Opt-Out) sends the STOP confirmation itself.
    await recordOptOut(db, {
      tenantId,
      leadId: lead.id,
      phone: from,
      source: "stop_keyword",
      messageId,
    });
    return recorded("stop");
  }
  if (keyword === "start") {
    await recordOptIn(db, { tenantId, leadId: lead.id, phone: from });
    return recorded("start");
  }
  if (keyword === "help") {
    // Twilio answers HELP with the text configured in the Messaging Service.
    return recorded("help");
  }

  if (isNaturalLanguageOptOut(sms.Body)) {
    await recordOptOut(db, {
      tenantId,
      leadId: lead.id,
      phone: from,
      source: "natural_language",
      messageId,
    });
    const tenant = await loadTenantContext(db, tenantId);
    await sendSms(db, {
      tenantId,
      leadId: lead.id,
      purpose: "transactional",
      allowAfterOptOut: true,
      templateKey: "opt_out_confirmation",
      body: renderTemplate(getTemplate(tenant.settings.templates, "opt_out_confirmation"), {}),
      dedupKey: `opt_out_confirmation:${messageId}`,
    });
    return recorded("natural_opt_out");
  }

  // 5. Everything else continues in the background (alerts now; AI in Phase 3).
  await inngest.send(
    inboundSmsReceived.create(
      { tenantId, leadId: lead.id, conversationId: conversation.id, messageId },
      { id: `inbound-${messageId}` },
    ),
  );
  return recorded(null);
}
