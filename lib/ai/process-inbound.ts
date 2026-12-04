import "server-only";

import { runAgent, type AgentOutcome } from "@/lib/ai/agent";
import type { AiClient, InboundClassification } from "@/lib/ai/client";
import { detectEmergency } from "@/lib/ai/emergency";
import { createStaffAlert } from "@/lib/alerts/staff";
import type { Db } from "@/lib/db/admin";
import type { Json } from "@/lib/db/types";
import {
  logEvent,
  recordIntegrationError,
  recordOptOut,
  setConversationState,
} from "@/lib/leads/records";
import { sendSms } from "@/lib/sms/send";
import { getTemplate, renderTemplate, TemplateError } from "@/lib/sms/templates";
import { isWithinBusinessHours } from "@/lib/sms/time-windows";
import { loadTenantContext, type TenantContext } from "@/lib/tenant/settings";

/**
 * What happens after a lead's SMS was stored (runs in Inngest, debounced per conversation):
 *
 *   1. Emergency keywords — deterministic, before any model (rule 5).
 *   2. Haiku classification — second net for emergencies and plain-language opt-outs.
 *   3. AI reply — only when the conversation is with the AI, the AI is on, and the office is
 *      closed (in business hours the attendant answers; she was already alerted).
 */

export type ProcessResult =
  | { outcome: "skipped"; reason: string }
  | { outcome: "emergency"; matched: string[]; textSent: boolean }
  | { outcome: "opted_out" }
  | { outcome: "agent"; agent: AgentOutcome };

export async function processInbound(
  db: Db,
  getAi: () => AiClient,
  args: { tenantId: string; leadId: string; conversationId: string; now?: Date },
): Promise<ProcessResult> {
  const now = args.now ?? new Date();
  const { tenantId, leadId, conversationId } = args;

  const conversation = await db
    .from("conversations")
    .select("state")
    .eq("tenant_id", tenantId)
    .eq("id", conversationId)
    .single();
  if (conversation.error) throw conversation.error;
  if (conversation.data.state === "opted_out") return { outcome: "skipped", reason: "opted_out" };

  // The lead's messages since our last reply (debounce may have grouped several).
  const recent = await db
    .from("messages")
    .select("id, direction, body, status, created_at")
    .eq("tenant_id", tenantId)
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(20);
  if (recent.error) throw recent.error;
  const pending: Array<{ id: string; body: string }> = [];
  for (const m of recent.data) {
    if (m.direction === "outbound" && !["blocked", "failed"].includes(m.status)) break;
    if (m.direction === "inbound") pending.unshift({ id: m.id, body: m.body });
  }
  const trigger = pending.at(-1);
  if (!trigger) return { outcome: "skipped", reason: "nothing_new_from_lead" };

  // Retried job or duplicate event: this message was already handled by the AI.
  const done = await db
    .from("ai_runs")
    .select("id", { count: "exact", head: true })
    .eq("tenant_id", tenantId)
    .eq("trigger_message_id", trigger.id)
    .eq("purpose", "conversation");
  if (done.error) throw done.error;
  if ((done.count ?? 0) > 0) return { outcome: "skipped", reason: "already_processed" };

  const text = pending.map((m) => m.body).join("\n");
  const tenant = await loadTenantContext(db, tenantId);

  // 1. Deterministic emergency detection.
  const matched = detectEmergency(text);
  if (matched.length > 0) {
    return handleEmergency(db, tenant, { leadId, conversationId, triggerId: trigger.id, matched });
  }

  // 2. Classifier (only if the AI is configured; without it the attendant still gets alerts).
  let ai: AiClient | null = null;
  try {
    ai = getAi();
  } catch (error) {
    await recordIntegrationError(db, {
      tenantId,
      leadId,
      provider: "anthropic",
      operation: "client_setup",
      message: error instanceof Error ? error.message : "AI client unavailable",
    });
  }

  if (ai) {
    const classification = await classify(db, ai, {
      tenantId,
      leadId,
      conversationId,
      triggerId: trigger.id,
      text,
    });
    if (classification?.emergency) {
      return handleEmergency(db, tenant, {
        leadId,
        conversationId,
        triggerId: trigger.id,
        matched: ["classifier"],
      });
    }
    if (classification?.opt_out) {
      const lead = await db
        .from("leads")
        .select("phone")
        .eq("tenant_id", tenantId)
        .eq("id", leadId)
        .single();
      if (lead.error) throw lead.error;
      await recordOptOut(db, {
        tenantId,
        leadId,
        phone: lead.data.phone,
        source: "natural_language",
        messageId: trigger.id,
      });
      await sendSms(db, {
        tenantId,
        leadId,
        purpose: "transactional",
        allowAfterOptOut: true,
        templateKey: "opt_out_confirmation",
        body: renderTemplate(getTemplate(tenant.settings.templates, "opt_out_confirmation"), {}),
        dedupKey: `opt_out_confirmation:${trigger.id}`,
      });
      return { outcome: "opted_out" };
    }
  }

  // 3. AI reply.
  if (conversation.data.state !== "ai_active")
    return { outcome: "skipped", reason: conversation.data.state };
  if (!tenant.aiEnabled || tenant.status !== "active")
    return { outcome: "skipped", reason: "ai_disabled" };
  if (isWithinBusinessHours(now, tenant.settings.business_hours)) {
    return { outcome: "skipped", reason: "business_hours" };
  }
  if (!ai) return { outcome: "skipped", reason: "ai_not_configured" };

  const agent = await runAgent(db, ai, {
    tenant,
    leadId,
    conversationId,
    triggerMessageId: trigger.id,
    now,
  });
  return { outcome: "agent", agent };
}

async function classify(
  db: Db,
  ai: AiClient,
  args: {
    tenantId: string;
    leadId: string;
    conversationId: string;
    triggerId: string;
    text: string;
  },
): Promise<InboundClassification | null> {
  const started = Date.now();
  try {
    const { result, usage, stopReason } = await ai.classifyInbound(args.text);
    await db.from("ai_runs").insert({
      tenant_id: args.tenantId,
      lead_id: args.leadId,
      conversation_id: args.conversationId,
      trigger_message_id: args.triggerId,
      purpose: "classification",
      model: ai.classifierModel,
      input: { text: args.text },
      output: { result, stop_reason: stopReason } as unknown as NonNullable<Json>,
      input_tokens: usage.inputTokens,
      output_tokens: usage.outputTokens,
      cache_read_tokens: usage.cacheReadTokens,
      cache_write_tokens: usage.cacheWriteTokens,
      latency_ms: Date.now() - started,
      status: "ok",
    });
    return result;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Classifier error";
    await recordIntegrationError(db, {
      tenantId: args.tenantId,
      leadId: args.leadId,
      provider: "anthropic",
      operation: "classification",
      message,
      context: { trigger_message_id: args.triggerId },
    });
    return null;
  }
}

/**
 * Fixed reviewed text + immediate alert + human takes over. If the tenant's emergency text is
 * still pending review, nothing is sent to the lead (we never improvise safety advice), but the
 * team is alerted all the same.
 */
async function handleEmergency(
  db: Db,
  tenant: TenantContext,
  args: { leadId: string; conversationId: string; triggerId: string; matched: string[] },
): Promise<ProcessResult> {
  const { leadId, conversationId, triggerId, matched } = args;

  let textSent = false;
  try {
    const body = renderTemplate(getTemplate(tenant.settings.templates, "emergency"), {});
    const result = await sendSms(db, {
      tenantId: tenant.id,
      leadId,
      purpose: "transactional",
      templateKey: "emergency",
      body,
      dedupKey: `emergency:${triggerId}`,
    });
    textSent = result.status === "sent" || result.status === "duplicate";
  } catch (error) {
    if (!(error instanceof TemplateError)) throw error;
    await recordIntegrationError(db, {
      tenantId: tenant.id,
      leadId,
      provider: "other",
      operation: "emergency_text",
      message: "Emergency text is missing or pending review; nothing was sent to the lead",
    });
  }

  const urgency = await db
    .from("leads")
    .update({ urgency: "emergency" })
    .eq("tenant_id", tenant.id)
    .eq("id", leadId);
  if (urgency.error) throw urgency.error;

  const open = await db
    .from("handoffs")
    .select("id", { count: "exact", head: true })
    .eq("tenant_id", tenant.id)
    .eq("conversation_id", conversationId)
    .eq("reason", "emergency")
    .is("resolved_at", null);
  if (open.error) throw open.error;
  if ((open.count ?? 0) === 0) {
    const handoff = await db.from("handoffs").insert({
      tenant_id: tenant.id,
      lead_id: leadId,
      conversation_id: conversationId,
      reason: "emergency",
      summary: `Possible emergency (${matched.join(", ")}). ${textSent ? "Safety text sent." : "Safety text NOT sent."} Call the lead now.`,
      requested_by: "system",
    });
    if (handoff.error) throw handoff.error;
  }

  await setConversationState(db, tenant.id, leadId, "human_control", ["ai_active"]);
  await logEvent(db, {
    tenantId: tenant.id,
    leadId,
    type: "emergency_detected",
    actorType: "system",
    data: { matched: matched.join(","), text_sent: textSent },
  });
  // Always by SMS, day or night.
  await createStaffAlert(db, {
    tenantId: tenant.id,
    leadId,
    kind: "emergency",
    title: "POSSIBLE EMERGENCY — call the lead now",
    body: textSent ? "Safety text sent" : "Safety text NOT sent",
    sms: true,
  });
  return { outcome: "emergency", matched, textSent };
}
