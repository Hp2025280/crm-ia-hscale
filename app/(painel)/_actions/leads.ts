"use server";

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
  service_type: z.enum([
    "repair",
    "replacement",
    "new_installation",
    "maintenance",
    "duct_cleaning",
    "other",
    "unknown",
  ]),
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
    .select("stage")
    .eq("tenant_id", ctx.tenantId)
    .eq("id", id.data)
    .maybeSingle();
  if (!before) return { status: "error" };

  const values = { ...parsed.data };
  if (values.stage !== "lost") values.lost_reason = null;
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
