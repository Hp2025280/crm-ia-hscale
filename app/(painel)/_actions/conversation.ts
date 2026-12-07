"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/db/admin";
import { MAX_HUMAN_SMS_CHARS } from "@/lib/panel/limits";
import { getPanelContext } from "@/lib/panel/session";
import { type BlockReason, sendSms } from "@/lib/sms/send";

export type SendResultForPanel =
  | { ok: true }
  | { ok: false; error: "invalid" | "too_long" | "not_found" | "failed" }
  | { ok: false; error: "blocked"; reason: BlockReason };

/**
 * A staff member texts the lead from the panel. Goes through the single send gate
 * (lib/sms/send.ts) like every other SMS. Sending takes the conversation over from the AI so
 * the AI does not answer the lead's reply at the same time.
 *
 * clientKey is generated once per message in the browser: a double click or a retry never
 * sends twice.
 */
export async function sendHumanMessage(
  leadId: string,
  body: string,
  clientKey: string,
): Promise<SendResultForPanel> {
  const parsed = z
    .object({ leadId: z.uuid(), body: z.string().trim().min(1), clientKey: z.uuid() })
    .safeParse({ leadId, body, clientKey });
  if (!parsed.success) return { ok: false, error: "invalid" };
  if (parsed.data.body.length > MAX_HUMAN_SMS_CHARS) return { ok: false, error: "too_long" };

  const ctx = await getPanelContext();
  // Membership check through RLS: the lead must belong to the user's company.
  const { data: lead } = await ctx.db
    .from("leads")
    .select("id")
    .eq("tenant_id", ctx.tenantId)
    .eq("id", parsed.data.leadId)
    .maybeSingle();
  if (!lead) return { ok: false, error: "not_found" };

  await ctx.db
    .from("conversations")
    .update({ state: "human_control", assigned_user_id: ctx.userId })
    .eq("tenant_id", ctx.tenantId)
    .eq("lead_id", lead.id)
    .eq("state", "ai_active");

  // The send gate writes messages, which the panel user may not do directly.
  const result = await sendSms(createSupabaseAdminClient(), {
    tenantId: ctx.tenantId,
    leadId: lead.id,
    body: parsed.data.body,
    purpose: "human",
    dedupKey: `human:${parsed.data.clientKey}`,
    senderUserId: ctx.userId,
  });
  refresh();
  if (result.status === "blocked") return { ok: false, error: "blocked", reason: result.reason };
  if (result.status === "failed") return { ok: false, error: "failed" };
  return { ok: true };
}

const leadIdSchema = z.uuid();

/** "Take over": the AI stops answering this lead. */
export async function takeOver(leadId: string): Promise<{ ok: boolean }> {
  const id = leadIdSchema.safeParse(leadId);
  if (!id.success) return { ok: false };
  const ctx = await getPanelContext();
  const { error } = await ctx.db
    .from("conversations")
    .update({ state: "human_control", assigned_user_id: ctx.userId })
    .eq("tenant_id", ctx.tenantId)
    .eq("lead_id", id.data)
    .eq("state", "ai_active");
  if (error) throw error;
  refresh();
  return { ok: true };
}

/** "Give back to AI": the AI answers the lead's next message. Open hand-offs are closed. */
export async function giveBackToAi(leadId: string): Promise<{ ok: boolean }> {
  const id = leadIdSchema.safeParse(leadId);
  if (!id.success) return { ok: false };
  const ctx = await getPanelContext();
  const { error } = await ctx.db
    .from("conversations")
    .update({ state: "ai_active", assigned_user_id: null })
    .eq("tenant_id", ctx.tenantId)
    .eq("lead_id", id.data)
    .eq("state", "human_control");
  if (error) throw error;
  await resolveOpenHandoffs(ctx, id.data);
  refresh();
  return { ok: true };
}

export async function resolveHandoffs(leadId: string): Promise<{ ok: boolean }> {
  const id = leadIdSchema.safeParse(leadId);
  if (!id.success) return { ok: false };
  const ctx = await getPanelContext();
  await resolveOpenHandoffs(ctx, id.data);
  refresh();
  return { ok: true };
}

async function resolveOpenHandoffs(
  ctx: Awaited<ReturnType<typeof getPanelContext>>,
  leadId: string,
): Promise<void> {
  const { error } = await ctx.db
    .from("handoffs")
    .update({ resolved_at: new Date().toISOString(), resolved_by: ctx.userId })
    .eq("tenant_id", ctx.tenantId)
    .eq("lead_id", leadId)
    .is("resolved_at", null);
  if (error) throw error;
}
