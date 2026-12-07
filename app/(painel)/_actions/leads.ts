"use server";

import { LEAD_SERVICE_TYPES } from "@/lib/leads/services";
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
  stage: z.enum([
    "new",
    "contacting",
    "qualified",
    "appointment_requested",
    "appointment_confirmed",
    "won",
    "lost",
    "dormant",
  ]),
  lost_reason: text(500),
  notes: z.string().max(10_000),
  // Dollars as typed ("12,500" or "12500.00"); stored in cents.
  deal_value: z
    .string()
    .trim()
    .transform((v) => v.replace(/[$,\s]/g, ""))
    .pipe(z.union([z.literal(""), z.string().regex(/^\d{1,9}(\.\d{1,2})?$/)]))
    .transform((v) => (v === "" ? null : Math.round(Number(v) * 100))),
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
