"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { logHumanEvent } from "@/lib/panel/events";
import { getPanelContext } from "@/lib/panel/session";

const OUTCOMES = [
  "answered",
  "no_answer",
  "voicemail",
  "busy",
  "wrong_number",
  "callback_requested",
] as const;

type Result = { ok: true } | { ok: false; error: "invalid" | "not_found" };

/** "Call" button: marks the task in progress and records the first human attempt (KPI). */
export async function startCall(taskId: string): Promise<Result> {
  const id = z.uuid().safeParse(taskId);
  if (!id.success) return { ok: false, error: "invalid" };
  const ctx = await getPanelContext();
  const now = new Date().toISOString();

  const { data: task, error } = await ctx.db
    .from("call_tasks")
    .update({ status: "in_progress", started_at: now, started_by: ctx.userId })
    .eq("tenant_id", ctx.tenantId)
    .eq("id", id.data)
    .in("status", ["pending", "in_progress"])
    .select("lead_id, kind")
    .maybeSingle();
  if (error) throw error;
  if (!task) return { ok: false, error: "not_found" };

  const { data: lead } = await ctx.db
    .from("leads")
    .select("stage, first_human_attempt_at")
    .eq("tenant_id", ctx.tenantId)
    .eq("id", task.lead_id)
    .single();
  if (lead) {
    const patch: { first_human_attempt_at?: string; stage?: string } = {};
    if (!lead.first_human_attempt_at) patch.first_human_attempt_at = now;
    if (lead.stage === "new") patch.stage = "contacting";
    if (Object.keys(patch).length) {
      const update = await ctx.db
        .from("leads")
        .update(patch)
        .eq("tenant_id", ctx.tenantId)
        .eq("id", task.lead_id);
      if (update.error) throw update.error;
      if (patch.stage) {
        await logHumanEvent(ctx, task.lead_id, "stage_changed", {
          fromValue: lead.stage,
          toValue: patch.stage,
        });
      }
    }
  }
  await logHumanEvent(ctx, task.lead_id, "call_started", { data: { kind: task.kind } });
  refresh();
  return { ok: true };
}

/** Outcome buttons: completes the call task. */
export async function finishCall(taskId: string, outcome: string): Promise<Result> {
  const parsed = z
    .object({ id: z.uuid(), outcome: z.enum(OUTCOMES) })
    .safeParse({ id: taskId, outcome });
  if (!parsed.success) return { ok: false, error: "invalid" };
  const ctx = await getPanelContext();
  const now = new Date().toISOString();

  const { data: current } = await ctx.db
    .from("call_tasks")
    .select("started_at")
    .eq("tenant_id", ctx.tenantId)
    .eq("id", parsed.data.id)
    .maybeSingle();
  if (!current) return { ok: false, error: "not_found" };

  const { data: task, error } = await ctx.db
    .from("call_tasks")
    .update({
      status: "completed",
      outcome: parsed.data.outcome,
      started_at: current.started_at ?? now,
      started_by: current.started_at ? undefined : ctx.userId,
      ended_at: now,
    })
    .eq("tenant_id", ctx.tenantId)
    .eq("id", parsed.data.id)
    .in("status", ["pending", "in_progress"])
    .select("lead_id, kind")
    .maybeSingle();
  if (error) throw error;
  if (!task) return { ok: false, error: "not_found" };

  await logHumanEvent(ctx, task.lead_id, "call_completed", {
    toValue: parsed.data.outcome,
    data: { kind: task.kind },
  });
  refresh();
  return { ok: true };
}
