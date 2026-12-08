"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/db/admin";
import { logHumanEvent } from "@/lib/panel/events";
import { getPanelContext, isManager } from "@/lib/panel/session";
import {
  ATTEMPT_OUTCOMES,
  CHANNELS,
  financingSchema,
  nextFollowUpAt,
  quoteOptionsSchema,
  recoveryCadence,
  recoveryCadenceSchema,
} from "@/lib/recovery/rules";

/*
 * Sales Recovery: follow-up attempts, reactivation, the 4-option quote (owner only) and the
 * financing / recovery-cadence settings (owners and managers).
 */

type Result = { ok: true } | { ok: false; error: string };

const RECOVERY_STAGES = ["estimate", "recovery"];

/** Logs a follow-up contact and schedules the next one by the recovery cadence. */
export async function logFollowUpAttempt(input: {
  leadId: string;
  channel: string;
  outcome: string;
  note: string;
}): Promise<Result> {
  const parsed = z
    .object({
      leadId: z.uuid(),
      channel: z.enum(CHANNELS),
      outcome: z.enum(ATTEMPT_OUTCOMES),
      note: z.string().trim().max(1000),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const ctx = await getPanelContext();
  if (ctx.role === "tech") return { ok: false, error: "forbidden" };

  const { data: lead } = await ctx.db
    .from("leads")
    .select("id, stage, first_human_attempt_at")
    .eq("tenant_id", ctx.tenantId)
    .eq("id", parsed.data.leadId)
    .maybeSingle();
  if (!lead) return { ok: false, error: "not_found" };

  await logHumanEvent(ctx, lead.id, "follow_up_attempt", {
    toValue: parsed.data.outcome,
    data: { channel: parsed.data.channel, text: parsed.data.note || null },
  });

  const update: {
    first_human_attempt_at?: string;
    stage?: string;
    next_action_at?: string | null;
    next_action?: string | null;
  } = {};
  const now = new Date();
  if (!lead.first_human_attempt_at) update.first_human_attempt_at = now.toISOString();
  if (lead.stage === "new") update.stage = "contacting";
  if (RECOVERY_STAGES.includes(lead.stage)) {
    const [{ count }, settings] = await Promise.all([
      ctx.db
        .from("pipeline_events")
        .select("id", { count: "exact", head: true })
        .eq("tenant_id", ctx.tenantId)
        .eq("lead_id", lead.id)
        .eq("type", "follow_up_attempt"),
      ctx.db
        .from("tenant_settings")
        .select("recovery_cadence")
        .eq("tenant_id", ctx.tenantId)
        .single(),
    ]);
    const cadence = recoveryCadence(settings.data?.recovery_cadence);
    const next = nextFollowUpAt(cadence, count ?? 1, now.getTime());
    update.next_action_at = next ? next.toISOString() : null;
    update.next_action = next
      ? (cadence[Math.min(count ?? 1, cadence.length - 1)]?.ch ?? "call")
      : null;
  }
  if (Object.keys(update).length) {
    const { error } = await ctx.db
      .from("leads")
      .update(update)
      .eq("tenant_id", ctx.tenantId)
      .eq("id", lead.id);
    if (error) return { ok: false, error: "error" };
  }
  if (update.stage) {
    await logHumanEvent(ctx, lead.id, "stage_changed", {
      fromValue: lead.stage,
      toValue: update.stage,
    });
  }
  refresh();
  return { ok: true };
}

/** Brings a lost or stalled lead back into Sales Recovery with a call task for today. */
export async function reactivateLead(leadId: string): Promise<Result> {
  const id = z.uuid().safeParse(leadId);
  if (!id.success) return { ok: false, error: "invalid" };
  const ctx = await getPanelContext();
  if (ctx.role === "tech") return { ok: false, error: "forbidden" };

  const { data: lead } = await ctx.db
    .from("leads")
    .select("id, stage, first_name, last_name, assigned_user_id")
    .eq("tenant_id", ctx.tenantId)
    .eq("id", id.data)
    .maybeSingle();
  if (!lead) return { ok: false, error: "not_found" };
  if (["won", "recovery", "estimate"].includes(lead.stage)) return { ok: false, error: "invalid" };

  const now = new Date();
  const { error } = await ctx.db
    .from("leads")
    .update({
      stage: "recovery",
      lost_reason: null,
      next_action_at: now.toISOString(),
      next_action: "call",
    })
    .eq("tenant_id", ctx.tenantId)
    .eq("id", lead.id);
  if (error) return { ok: false, error: "error" };
  await logHumanEvent(ctx, lead.id, "stage_changed", {
    fromValue: lead.stage,
    toValue: "recovery",
  });
  await logHumanEvent(ctx, lead.id, "reactivated");

  const endOfDay = new Date(now);
  endOfDay.setUTCHours(23, 0, 0, 0);
  const name = [lead.first_name, lead.last_name].filter(Boolean).join(" ") || "lead";
  await ctx.db.from("tasks").insert({
    tenant_id: ctx.tenantId,
    lead_id: lead.id,
    title: `Reactivation call: ${name}`,
    due_at: endOfDay.toISOString(),
    assigned_user_id: lead.assigned_user_id ?? ctx.userId,
    created_by: ctx.userId,
  });
  refresh();
  return { ok: true };
}

/** The 4-option quote. Only the owner builds quotes; the chosen option sets the deal value. */
export async function saveQuote(leadId: string, options: unknown): Promise<Result> {
  const id = z.uuid().safeParse(leadId);
  const parsed = quoteOptionsSchema.safeParse(options);
  if (!id.success || !parsed.success) return { ok: false, error: "invalid" };
  const ctx = await getPanelContext();
  if (ctx.role !== "owner") return { ok: false, error: "owner_only" };

  const admin = createSupabaseAdminClient();
  const { data: lead } = await admin
    .from("leads")
    .select("id")
    .eq("tenant_id", ctx.tenantId)
    .eq("id", id.data)
    .maybeSingle();
  if (!lead) return { ok: false, error: "not_found" };

  const { error } = await admin.from("lead_quotes").upsert(
    {
      tenant_id: ctx.tenantId,
      lead_id: lead.id,
      options: parsed.data,
      updated_by: ctx.userId,
    },
    { onConflict: "tenant_id,lead_id" },
  );
  if (error) return { ok: false, error: "error" };

  const chosen = parsed.data.find((o) => o.chosen && o.price_cents > 0);
  if (chosen) {
    await admin
      .from("leads")
      .update({ deal_value_cents: chosen.price_cents })
      .eq("tenant_id", ctx.tenantId)
      .eq("id", lead.id);
  }
  await logHumanEvent(ctx, lead.id, "quote_updated", {
    data: { chosen: chosen?.name ?? null, value_cents: chosen?.price_cents ?? null },
  });
  refresh();
  return { ok: true };
}

/* ---------- settings: financing plans and recovery cadence ---------- */

export async function saveFinancingPlans(plans: unknown): Promise<Result> {
  const parsed = financingSchema.min(1).safeParse(plans);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const ctx = await getPanelContext();
  if (!isManager(ctx.role)) return { ok: false, error: "forbidden" };
  const { error } = await createSupabaseAdminClient()
    .from("tenant_settings")
    .update({ financing: parsed.data })
    .eq("tenant_id", ctx.tenantId);
  if (error) return { ok: false, error: "error" };
  refresh();
  return { ok: true };
}

export async function saveRecoveryCadence(steps: unknown): Promise<Result> {
  const parsed = recoveryCadenceSchema.safeParse(steps);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const ctx = await getPanelContext();
  if (!isManager(ctx.role)) return { ok: false, error: "forbidden" };
  const sorted = [...parsed.data].sort((a, b) => a.day - b.day);
  const { error } = await createSupabaseAdminClient()
    .from("tenant_settings")
    .update({ recovery_cadence: sorted })
    .eq("tenant_id", ctx.tenantId);
  if (error) return { ok: false, error: "error" };
  refresh();
  return { ok: true };
}
