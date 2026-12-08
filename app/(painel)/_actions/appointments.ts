"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { confirmationVars } from "@/lib/appointments/confirmation";
import { createSupabaseAdminClient } from "@/lib/db/admin";
import { recordIntegrationError } from "@/lib/leads/records";
import { logHumanEvent } from "@/lib/panel/events";
import { zonedTimeToUtc } from "@/lib/panel/format";
import { getPanelContext } from "@/lib/panel/session";
import { type BlockReason, sendSms } from "@/lib/sms/send";
import { getTemplate, renderTemplate, TemplateError } from "@/lib/sms/templates";
import { loadTenantContext } from "@/lib/tenant/settings";

export type ConfirmResult =
  | { ok: true; sms: "sent" }
  | { ok: true; sms: "blocked"; reason: BlockReason }
  | { ok: true; sms: "failed" | "template" }
  | { ok: false; error: "invalid" | "invalid_time" | "in_past" | "not_found" };

const confirmSchema = z.object({
  id: z.uuid(),
  date: z.iso.date(),
  start: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  end: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  technicianId: z.union([z.literal(""), z.uuid()]),
});

/**
 * A staff member confirms a visit the AI (or the team) requested. Runs as the signed-in user:
 * the database trigger refuses confirmations without a user and records who confirmed.
 * Then the confirmation SMS goes out through the send gate (transactional).
 */
export async function confirmAppointment(form: {
  id: string;
  date: string;
  start: string;
  end: string;
  technicianId: string;
}): Promise<ConfirmResult> {
  const parsed = confirmSchema.safeParse(form);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const ctx = await getPanelContext();
  // The technician is a member of the same company; their name goes into the visit (and SMS).
  let technician: { id: string; name: string } | null = null;
  if (parsed.data.technicianId) {
    const { data: member } = await ctx.db
      .from("memberships")
      .select("user_id, display_name")
      .eq("tenant_id", ctx.tenantId)
      .eq("user_id", parsed.data.technicianId)
      .maybeSingle();
    if (!member) return { ok: false, error: "invalid" };
    technician = { id: member.user_id, name: member.display_name };
  }
  const tz = ctx.tenant.timezone;
  const start = zonedTimeToUtc(parsed.data.date, parsed.data.start, tz);
  const end = zonedTimeToUtc(parsed.data.date, parsed.data.end, tz);
  if (end <= start) return { ok: false, error: "invalid_time" };
  if (start.getTime() < Date.now()) return { ok: false, error: "in_past" };

  const { data: visit, error } = await ctx.db
    .from("appointment_requests")
    .update({
      status: "confirmed",
      confirmed_start: start.toISOString(),
      confirmed_end: end.toISOString(),
      technician_user_id: technician?.id ?? null,
      technician_name: technician?.name ?? null,
    })
    .eq("tenant_id", ctx.tenantId)
    .eq("id", parsed.data.id)
    .in("status", ["requested", "change_requested", "confirmed"])
    .select("id, lead_id, leads (first_name, address_line1, city, state, stage)")
    .maybeSingle();
  if (error) throw error;
  if (!visit?.leads) return { ok: false, error: "not_found" };
  const lead = visit.leads;

  if (lead.stage !== "appointment_confirmed") {
    const stage = await ctx.db
      .from("leads")
      .update({ stage: "appointment_confirmed" })
      .eq("tenant_id", ctx.tenantId)
      .eq("id", visit.lead_id);
    if (stage.error) throw stage.error;
    await logHumanEvent(ctx, visit.lead_id, "stage_changed", {
      fromValue: lead.stage,
      toValue: "appointment_confirmed",
    });
  }
  await logHumanEvent(ctx, visit.lead_id, "appointment_confirmed", {
    data: { appointment_id: visit.id, start: start.toISOString() },
  });

  // SMS: the panel user may not write messages, so the send gate uses the admin client with
  // the tenant from the membership.
  const admin = createSupabaseAdminClient();
  let body: string;
  try {
    const tenant = await loadTenantContext(admin, ctx.tenantId);
    body = renderTemplate(
      getTemplate(tenant.settings.templates, "appointment_confirmed"),
      confirmationVars(lead, start, end, tz),
    );
  } catch (err) {
    if (!(err instanceof TemplateError)) throw err;
    await recordIntegrationError(admin, {
      tenantId: ctx.tenantId,
      leadId: visit.lead_id,
      provider: "other",
      operation: "appointment_confirmation_sms",
      message: err.message,
    });
    refresh();
    return { ok: true, sms: "template" };
  }

  const result = await sendSms(admin, {
    tenantId: ctx.tenantId,
    leadId: visit.lead_id,
    body,
    purpose: "transactional",
    templateKey: "appointment_confirmed",
    dedupKey: `appointment_confirmed:${visit.id}:${start.toISOString()}`,
    senderUserId: ctx.userId,
  });
  refresh();
  if (result.status === "blocked") return { ok: true, sms: "blocked", reason: result.reason };
  if (result.status === "failed") return { ok: true, sms: "failed" };
  return { ok: true, sms: "sent" };
}

const statusSchema = z.object({
  id: z.uuid(),
  status: z.enum(["completed", "no_show", "cancelled"]),
  reason: z.string().trim().max(500).optional(),
});

/** After the visit: completed / no-show, or cancel a request or a confirmed visit. */
export async function setVisitStatus(
  id: string,
  status: string,
  reason?: string,
): Promise<{ ok: boolean }> {
  const parsed = statusSchema.safeParse({ id, status, reason });
  if (!parsed.success) return { ok: false };
  const ctx = await getPanelContext();
  const allowedFrom =
    parsed.data.status === "cancelled"
      ? ["requested", "change_requested", "confirmed"]
      : ["confirmed"];
  const { data: visit, error } = await ctx.db
    .from("appointment_requests")
    .update({
      status: parsed.data.status,
      cancel_reason: parsed.data.status === "cancelled" ? (parsed.data.reason ?? null) : undefined,
    })
    .eq("tenant_id", ctx.tenantId)
    .eq("id", parsed.data.id)
    .in("status", allowedFrom)
    .select("id, lead_id, leads (stage)")
    .maybeSingle();
  if (error) throw error;
  if (!visit) return { ok: false };
  await logHumanEvent(ctx, visit.lead_id, "appointment_status_changed", {
    toValue: parsed.data.status,
    data: { appointment_id: visit.id },
  });
  // Completing the visit moves the lead to "Visit completed" (Plenum's funnel).
  if (parsed.data.status === "completed" && visit.leads?.stage === "appointment_confirmed") {
    const { error: stageError } = await ctx.db
      .from("leads")
      .update({ stage: "visited" })
      .eq("tenant_id", ctx.tenantId)
      .eq("id", visit.lead_id);
    if (stageError) throw stageError;
    await logHumanEvent(ctx, visit.lead_id, "stage_changed", {
      fromValue: "appointment_confirmed",
      toValue: "visited",
    });
  }
  refresh();
  return { ok: true };
}
