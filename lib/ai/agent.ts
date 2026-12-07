import "server-only";

import type {
  BetaContentBlock,
  BetaMessage,
  BetaMessageParam,
  BetaToolResultBlockParam,
} from "@anthropic-ai/sdk/resources/beta/messages/messages";
import type { AiClient, Usage } from "@/lib/ai/client";
import { checkAiReply, type GuardViolation } from "@/lib/ai/guards";
import { buildSystemBlocks, type PromptLead } from "@/lib/ai/prompt";
import { TOOL_DEFINITIONS, executeTool, type ToolContext } from "@/lib/ai/tools";
import type { Db } from "@/lib/db/admin";
import type { Json } from "@/lib/db/types";
import { recordIntegrationError, setConversationState } from "@/lib/leads/records";
import { sendSms } from "@/lib/sms/send";
import { getTemplate, renderTemplate } from "@/lib/sms/templates";
import { nextBusinessOpening } from "@/lib/sms/time-windows";
import type { TenantContext } from "@/lib/tenant/settings";

/**
 * One AI turn: read the conversation, let the model use tools, check the reply, send it.
 * Manual tool-use loop with the official SDK (no agent framework). Every run is recorded in
 * ai_runs, including failures.
 */

/** Model calls per turn. A normal turn needs 1-3 (tools, then the reply). */
export const MAX_MODEL_CALLS = 6;
/** Messages of history sent to the model. */
export const HISTORY_LIMIT = 30;

export type AgentOutcome =
  | { outcome: "replied"; messageId: string; sendStatus: string }
  | { outcome: "no_reply"; reason: string }
  | { outcome: "blocked_by_guard"; violations: GuardViolation[] }
  | { outcome: "opted_out" }
  | { outcome: "error"; error: string };

type HistoryRow = { direction: string; sender_type: string; body: string; status: string };

/**
 * Stored SMS → model messages. Inbound = user, outbound = assistant. Consecutive messages of
 * the same side are joined. The list must start with the lead (a user turn), so earlier
 * outbound texts become a note at the start.
 */
export function toModelMessages(rows: HistoryRow[]): BetaMessageParam[] {
  const usable = rows.filter(
    (r) => r.direction === "inbound" || !["blocked", "failed"].includes(r.status),
  );
  const turns: Array<{ role: "user" | "assistant"; texts: string[] }> = [];
  for (const row of usable) {
    const role = row.direction === "inbound" ? "user" : "assistant";
    const text =
      role === "assistant" && row.sender_type === "human"
        ? `[sent by a team member] ${row.body}`
        : row.body;
    const last = turns.at(-1);
    if (last && last.role === role) last.texts.push(text);
    else turns.push({ role, texts: [text] });
  }
  if (turns[0]?.role === "assistant") {
    turns.unshift({ role: "user", texts: ["[The conversation started with our messages below.]"] });
  }
  return turns.map((t) => ({ role: t.role, content: t.texts.join("\n") }));
}

function finalText(content: BetaContentBlock[]): string {
  return content
    .filter((b): b is Extract<BetaContentBlock, { type: "text" }> => b.type === "text")
    .map((b) => b.text)
    .join("\n")
    .trim();
}

function addUsage(total: Usage, message: BetaMessage): void {
  total.inputTokens += message.usage.input_tokens;
  total.outputTokens += message.usage.output_tokens;
  total.cacheReadTokens += message.usage.cache_read_input_tokens ?? 0;
  total.cacheWriteTokens += message.usage.cache_creation_input_tokens ?? 0;
}

export async function runAgent(
  db: Db,
  ai: AiClient,
  args: {
    tenant: TenantContext;
    leadId: string;
    conversationId: string;
    triggerMessageId: string;
    now: Date;
  },
): Promise<AgentOutcome> {
  const { tenant, leadId, conversationId, triggerMessageId, now } = args;
  const started = Date.now();
  const usage: Usage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };
  const toolLog: Array<{ name: string; input: unknown; result: unknown }> = [];
  const ctx: ToolContext = {
    db,
    tenant,
    leadId,
    conversationId,
    now,
    effects: { handoff: false, optedOut: false },
  };

  const [leadQuery, historyQuery, requestQuery] = await Promise.all([
    db
      .from("leads")
      .select(
        "first_name, last_name, email, address_line1, city, state, zip, service_type, property_type, urgency, stage, qualification, timezone",
      )
      .eq("tenant_id", tenant.id)
      .eq("id", leadId)
      .single(),
    db
      .from("messages")
      .select("direction, sender_type, body, status")
      .eq("tenant_id", tenant.id)
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: false })
      .limit(HISTORY_LIMIT),
    db
      .from("appointment_requests")
      .select("status, preferred_date, preferred_period")
      .eq("tenant_id", tenant.id)
      .eq("lead_id", leadId)
      .in("status", ["requested", "confirmed", "change_requested"])
      .maybeSingle(),
  ]);
  if (leadQuery.error) throw leadQuery.error;
  if (historyQuery.error) throw historyQuery.error;
  if (requestQuery.error) throw requestQuery.error;

  const messages = toModelMessages([...historyQuery.data].reverse());
  if (messages.at(-1)?.role !== "user") {
    return { outcome: "no_reply", reason: "nothing_new_from_lead" };
  }

  const { timezone: leadTimezone, ...lead } = leadQuery.data;
  const system = buildSystemBlocks(
    { name: tenant.name, settings: tenant.settings },
    {
      lead: lead as PromptLead,
      openAppointmentRequest: requestQuery.data,
      now,
      timezone: leadTimezone ?? tenant.timezone,
      nextBusinessOpening: nextBusinessOpening(now, tenant.settings.business_hours),
    },
  );

  const input = { system, messages: structuredClone(messages) };
  let outcome: AgentOutcome;
  let replyText = "";
  let lastStopReason: string | null = null;

  try {
    let finished = false;
    for (let call = 0; call < MAX_MODEL_CALLS && !finished; call++) {
      const response = await ai.converse({ system, messages, tools: TOOL_DEFINITIONS });
      addUsage(usage, response);
      lastStopReason = response.stop_reason;
      messages.push({ role: "assistant", content: response.content });

      if (response.stop_reason === "tool_use") {
        const results: BetaToolResultBlockParam[] = [];
        for (const block of response.content) {
          if (block.type !== "tool_use") continue;
          const result = await executeTool(ctx, block.name, block.input);
          toolLog.push({ name: block.name, input: block.input, result });
          results.push({
            type: "tool_result",
            tool_use_id: block.id,
            content: JSON.stringify(
              result.ok ? result.data : { error: result.error, message: result.message },
            ),
            is_error: !result.ok,
          });
        }
        messages.push({ role: "user", content: results });
        // After an opt-out the model must not write anything else.
        if (ctx.effects.optedOut) finished = true;
        continue;
      }

      if (response.stop_reason === "pause_turn") continue;
      replyText = finalText(response.content);
      finished = true;
    }

    outcome = await deliver(db, ctx, { replyText, lastStopReason, triggerMessageId });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown AI error";
    outcome = { outcome: "error", error: message };
    await recordIntegrationError(db, {
      tenantId: tenant.id,
      leadId,
      provider: "anthropic",
      operation: "conversation",
      message,
      context: { trigger_message_id: triggerMessageId },
    });
    // The lead is not left without a human: hand the conversation over.
    await handOver(
      db,
      ctx,
      "ai_uncertain",
      "The AI failed to answer (technical error). Please follow up.",
    );
  }

  const audit = await db.from("ai_runs").insert({
    tenant_id: tenant.id,
    lead_id: leadId,
    conversation_id: conversationId,
    trigger_message_id: triggerMessageId,
    purpose: "conversation",
    model: ai.conversationModel,
    input: input as unknown as NonNullable<Json>,
    output: {
      reply: replyText,
      stop_reason: lastStopReason,
      outcome,
    } as unknown as NonNullable<Json>,
    tool_calls: toolLog as unknown as NonNullable<Json>,
    input_tokens: usage.inputTokens,
    output_tokens: usage.outputTokens,
    cache_read_tokens: usage.cacheReadTokens,
    cache_write_tokens: usage.cacheWriteTokens,
    latency_ms: Date.now() - started,
    status: outcome.outcome === "error" ? "error" : "ok",
    error: outcome.outcome === "error" ? outcome.error : null,
  });
  if (audit.error) throw audit.error;

  return outcome;
}

async function deliver(
  db: Db,
  ctx: ToolContext,
  args: { replyText: string; lastStopReason: string | null; triggerMessageId: string },
): Promise<AgentOutcome> {
  const { tenant, leadId } = ctx;

  if (ctx.effects.optedOut) {
    await sendSms(db, {
      tenantId: tenant.id,
      leadId,
      purpose: "transactional",
      allowAfterOptOut: true,
      templateKey: "opt_out_confirmation",
      body: renderTemplate(getTemplate(tenant.settings.templates, "opt_out_confirmation"), {}),
      dedupKey: `opt_out_confirmation:${args.triggerMessageId}`,
    });
    return { outcome: "opted_out" };
  }

  if (args.lastStopReason === "refusal" || !args.replyText) {
    await handOver(db, ctx, "ai_uncertain", "The AI could not write a reply. Please follow up.");
    return { outcome: "no_reply", reason: args.lastStopReason ?? "empty_reply" };
  }

  const violations = checkAiReply(args.replyText, tenant.settings.approved_offer_text);
  if (violations.length > 0) {
    await handOver(
      db,
      ctx,
      "ai_uncertain",
      `The AI reply was held back by a safety check (${violations.join(", ")}). Please answer the lead.`,
    );
    return { outcome: "blocked_by_guard", violations };
  }

  const sent = await sendSms(db, {
    tenantId: tenant.id,
    leadId,
    purpose: "ai_reply",
    body: args.replyText,
    dedupKey: `ai_reply:${args.triggerMessageId}`,
  });

  // A handoff takes effect after the goodbye message went out.
  if (ctx.effects.handoff) {
    await setConversationState(db, tenant.id, leadId, "human_control", ["ai_active"]);
  }
  return { outcome: "replied", messageId: sent.messageId, sendStatus: sent.status };
}

/** Records a system handoff (when the AI itself could not) and gives the conversation to a human. */
async function handOver(
  db: Db,
  ctx: ToolContext,
  reason: "ai_uncertain",
  summary: string,
): Promise<void> {
  if (!ctx.effects.handoff) {
    await executeTool(ctx, "handoff_to_human", { reason, summary });
  }
  await setConversationState(db, ctx.tenant.id, ctx.leadId, "human_control", ["ai_active"]);
}
