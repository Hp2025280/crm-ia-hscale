"use server";

import { LEAD_SERVICE_TYPES } from "@/lib/leads/services";
import { LEAD_STAGES } from "@/lib/leads/stages";
import { refresh } from "next/cache";
import { z } from "zod";
import { logHumanEvent } from "@/lib/panel/events";
import { getPanelContext } from "@/lib/panel/session";

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v));

const STAGES = LEAD_STAGES;

// Dollars as typed ("12,500" or "12500.00"); stored in cents.
const dealValueSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[$,\s]/g, ""))
  .pipe(z.union([z.literal(""), z.string().regex(/^\d{1,9}(\.\d{1,2})?$/)]))
  .transform((v) => (v === "" ? null : Math.round(Number(v) * 100)));

const leadSchema = z.object({
  first_name: text(80),
  last_name: text(80),
  email: z
    .string()
    .trim()
    .max(320)
    .transform((v) => (v === "" ? null : v))
    .pipe(z.email().nullable()),
  address_line1: text(200),
  address_line2: text(200),
  city: text(100),
  state: z
    .string()
    .trim()
    .toUpperCase()
    .transform((v) => (v === "" ? null : v))
    .pipe(
      z
        .string()
        .regex(/^[A-Z]{2}$/)
        .nullable(),
    ),
  zip: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : v))
    .pipe(
      z
        .string()
        .regex(/^\d{5}(-\d{4})?$/)
        .nullable(),
    ),
  service_type: z.enum(LEAD_SERVICE_TYPES),
  urgency: z.enum(["emergency", "urgent", "normal", "low", "unknown"]),
  property_type: z.enum(["residential", "commercial", "unknown"]),
  stage: z.enum(STAGES),
  lost_reason: text(500),
  notes: z.string().max(10_000),
  deal_value: dealValueSchema,
  assigned_user_id: z.union([z.literal(""), z.uuid()]).transform((v) => (v === "" ? null : v)),
});

export type LeadFormState = {
  status: "idle" | "saved" | "invalid" | "error";
  fields?: string[];
};

export async function updateLead(
  leadId: string,
  _prev: LeadFormState,
  form: FormData,
): Promise<LeadFormState> {
  const id = z.uuid().safeParse(leadId);
  if (!id.success) return { status: "error" };
  const parsed = leadSchema.safeParse(
    Object.fromEntries(Object.keys(leadSchema.shape).map((k) => [k, form.get(k) ?? ""])),
  );
  if (!parsed.success) {
    return {
      status: "invalid",
      fields: [...new Set(parsed.error.issues.map((i) => String(i.path[0])))],
    };
  }
  const ctx = await getPanelContext();

  const { data: before } = await ctx.db
    .from("leads")
    .select("stage, won_at")
    .eq("tenant_id", ctx.tenantId)
    .eq("id", id.data)
    .maybeSingle();
  if (!before) return { status: "error" };

  const { deal_value, ...fields } = parsed.data;
  // The owner must be a member of the same company.
  if (fields.assigned_user_id) {
    const { data: member } = await ctx.db
      .from("memberships")
      .select("user_id")
      .eq("tenant_id", ctx.tenantId)
      .eq("user_id", fields.assigned_user_id)
      .maybeSingle();
    if (!member) return { status: "invalid", fields: ["assigned_user_id"] };
  }
  // The value goes to Google Ads with the "won" conversion, so a won lead must have one.
  if (fields.stage === "won" && deal_value === null) {
    return { status: "invalid", fields: ["deal_value"] };
  }
  const values = {
    ...fields,
    lost_reason: fields.stage === "lost" ? fields.lost_reason : null,
    deal_value_cents: deal_value,
    won_at: fields.stage === "won" ? (before.won_at ?? new Date().toISOString()) : null,
  };
  const { error } = await ctx.db
    .from("leads")
    .update(values)
    .eq("tenant_id", ctx.tenantId)
    .eq("id", id.data);
  if (error) return { status: "error" };

  if (before.stage !== values.stage) {
    await logHumanEvent(ctx, id.data, "stage_changed", {
      fromValue: before.stage,
      toValue: values.stage,
    });
  }
  refresh();
  return { status: "saved" };
}

export type MoveStageResult =
  { ok: true } | { ok: false; error: "value_required" | "invalid" | "not_found" | "error" };

/**
 * Pipeline drag and drop. Moving to "won" requires the deal value (it goes to Google Ads with
 * the "won" conversion); the value typed here replaces the one on the lead.
 */
export async function moveLeadStage(
  leadId: string,
  stage: string,
  dealValue = "",
  lostReason = "",
): Promise<MoveStageResult> {
  const parsed = z
    .object({
      id: z.uuid(),
      stage: z.enum(STAGES),
      dealValue: dealValueSchema,
      lostReason: text(500),
    })
    .safeParse({ id: leadId, stage, dealValue, lostReason });
  if (!parsed.success) return { ok: false, error: "invalid" };
  const { id, stage: to, dealValue: valueCents, lostReason: reason } = parsed.data;
  if (to === "won" && valueCents === null) return { ok: false, error: "value_required" };

  const ctx = await getPanelContext();
  const { data: before, error: readError } = await ctx.db
    .from("leads")
    .select("stage, won_at")
    .eq("tenant_id", ctx.tenantId)
    .eq("id", id)
    .maybeSingle();
  if (readError) return { ok: false, error: "error" };
  if (!before) return { ok: false, error: "not_found" };
  if (before.stage === to) return { ok: true };

  const { error } = await ctx.db
    .from("leads")
    .update({
      stage: to,
      won_at: to === "won" ? (before.won_at ?? new Date().toISOString()) : null,
      ...(to === "won" ? { deal_value_cents: valueCents } : {}),
      lost_reason: to === "lost" ? reason : null,
    })
    .eq("tenant_id", ctx.tenantId)
    .eq("id", id);
  if (error) return { ok: false, error: "error" };

  await logHumanEvent(ctx, id, "stage_changed", { fromValue: before.stage, toValue: to });
  refresh();
  return { ok: true };
}

/** "Add a note" in the lead's history. */
export async function addLeadNote(leadId: string, note: string): Promise<{ ok: boolean }> {
  const parsed = z
    .object({ id: z.uuid(), note: z.string().trim().min(1).max(2000) })
    .safeParse({ id: leadId, note });
  if (!parsed.success) return { ok: false };
  const ctx = await getPanelContext();
  const { data: lead } = await ctx.db
    .from("leads")
    .select("id")
    .eq("tenant_id", ctx.tenantId)
    .eq("id", parsed.data.id)
    .maybeSingle();
  if (!lead) return { ok: false };
  await logHumanEvent(ctx, lead.id, "note", { data: { text: parsed.data.note } });
  refresh();
  return { ok: true };
}
