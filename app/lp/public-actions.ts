"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { createStaffAlert } from "@/lib/alerts/staff";
import { createSupabaseAdminClient } from "@/lib/db/admin";
import {
  bookingDays,
  BOOKING_PERIODS,
  CALLBACK_TIMES,
  periodsFor,
  splitName,
} from "@/lib/landing/booking";
import { loadPublicPage, type PublicPageKind } from "@/lib/landing/public-pages";
import { submitLeadForm } from "@/lib/leads/form";
import { logEvent } from "@/lib/leads/records";
import { SERVICE_TYPES } from "@/lib/leads/services";

export type PublicFormState =
  | { status: "idle" }
  | { status: "ok"; outcome: "requested" | "updated" | "outside_area" | "callback" }
  | { status: "error"; fields: string[] };

const text = (max: number) => z.string().trim().max(max).optional().default("");

const baseSchema = z.object({
  name: z.string().trim().min(1).max(120),
  phone: z.string().trim().min(7).max(30),
  service: z.enum(SERVICE_TYPES).optional(),
  note: text(1000),
  consent: z.literal("on"),
});
const bookSchema = baseSchema.extend({
  address: text(200),
  zip: z
    .string()
    .trim()
    .regex(/^\d{5}$/),
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  period: z.enum(BOOKING_PERIODS),
});
const callbackSchema = baseSchema.extend({ when: z.enum(CALLBACK_TIMES) });

function fields(formData: FormData): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {};
  for (const [k, v] of formData.entries()) if (typeof v === "string" && v !== "") out[k] = v;
  return out;
}

/**
 * Public booking / call-back request. Creates or updates the lead with the consent proof
 * (same core as the lead forms), then records a visit *request* (a human confirms it) or a
 * call-back task. The tenant comes from the Host header.
 */
export async function submitPublicRequest(
  kind: PublicPageKind,
  _prev: PublicFormState,
  formData: FormData,
): Promise<PublicFormState> {
  // Honeypot: real visitors never see this field. Pretend it worked.
  if (formData.get("website")) {
    return { status: "ok", outcome: kind === "book" ? "requested" : "callback" };
  }

  const h = await headers();
  const db = createSupabaseAdminClient();
  const page = await loadPublicPage(db, h.get("host"), kind);
  if (!page) return { status: "error", fields: ["page"] };

  const raw = fields(formData);
  const parsed = (kind === "book" ? bookSchema : callbackSchema).safeParse(raw);
  if (!parsed.success) {
    return {
      status: "error",
      fields: [...new Set(parsed.error.issues.map((i) => String(i.path[0] ?? "")))],
    };
  }
  const form = parsed.data;
  const tenantId = page.tenant.id;
  const now = new Date();

  // The day must be one the page offers, with someone on duty in that period.
  if (kind === "book") {
    const b = form as z.infer<typeof bookSchema>;
    const hours = page.tenant.settings.business_hours;
    if (!bookingDays(now, hours).includes(b.day) || !periodsFor(hours, b.day).includes(b.period)) {
      return { status: "error", fields: ["day"] };
    }
  }

  const { first, last } = splitName(form.name);
  const book = kind === "book" ? (form as z.infer<typeof bookSchema>) : null;
  const result = await submitLeadForm(db, {
    tenantId,
    sourceId: page.sourceId,
    payload: {
      first_name: first,
      last_name: last,
      phone: form.phone,
      address_line1: book?.address || undefined,
      zip: book?.zip,
      service_type: form.service,
      message: form.note || undefined,
      consent: "on",
      // Proof uses the version this page shows, never one sent by the browser.
      consent_version: page.consentVersion,
      page_url: h.get("referer") ?? undefined,
    },
    ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() || null,
    userAgent: h.get("user-agent"),
  });
  if (!result.ok) return { status: "error", fields: result.fields ?? [] };
  const leadId = result.leadId;

  if (book) {
    const zips = page.tenant.settings.service_zips;
    if (zips.length && !zips.includes(book.zip)) {
      // Outside the service area: the lead is saved, the team follows up; no visit request.
      await logEvent(db, {
        tenantId,
        leadId,
        type: "booking_outside_area",
        actorType: "lead",
        data: { zip: book.zip },
      });
      return { status: "ok", outcome: "outside_area" };
    }
    return { status: "ok", outcome: await requestVisit(tenantId, leadId, first, book) };
  }

  const when = (form as z.infer<typeof callbackSchema>).when;
  await logEvent(db, {
    tenantId,
    leadId,
    type: "callback_requested",
    actorType: "lead",
    toValue: when,
  });
  // A new lead already gets its first-call task and alert from the new-lead flow.
  if (!result.created) {
    const task = await db.from("call_tasks").insert({
      tenant_id: tenantId,
      lead_id: leadId,
      kind: "callback",
      due_at: now.toISOString(),
    });
    // 23505: an open call-back task already exists — fine.
    if (task.error && task.error.code !== "23505") throw task.error;
    await createStaffAlert(db, {
      tenantId,
      leadId,
      kind: "call_due",
      title: `Call-back request from ${first}`,
      body: `Best time: ${when}`,
      sms: false,
    });
  }
  return { status: "ok", outcome: "callback" };
}

async function requestVisit(
  tenantId: string,
  leadId: string,
  firstName: string,
  form: { day: string; period: string; note: string; service?: string },
): Promise<"requested" | "updated"> {
  const db = createSupabaseAdminClient();
  const lead = await db
    .from("leads")
    .select("service_type")
    .eq("tenant_id", tenantId)
    .eq("id", leadId)
    .single();
  if (lead.error) throw lead.error;

  const inserted = await db
    .from("appointment_requests")
    .insert({
      tenant_id: tenantId,
      lead_id: leadId,
      service_type: lead.data.service_type,
      preferred_date: form.day,
      preferred_period: form.period,
      preferred_notes: form.note || null,
      created_by: "lead",
    })
    .select("id")
    .single();

  let outcome: "requested" | "updated" = "requested";
  let requestId: string;
  if (inserted.error) {
    if (inserted.error.code !== "23505") throw inserted.error;
    // The lead already has an open request: record the new preference on it. A confirmed visit
    // becomes "change requested" so the team sees it; nothing is moved automatically.
    const open = await db
      .from("appointment_requests")
      .select("id, status")
      .eq("tenant_id", tenantId)
      .eq("lead_id", leadId)
      .in("status", ["requested", "confirmed", "change_requested"])
      .single();
    if (open.error) throw open.error;
    const updated = await db
      .from("appointment_requests")
      .update({
        status: open.data.status === "confirmed" ? "change_requested" : open.data.status,
        preferred_date: form.day,
        preferred_period: form.period,
        preferred_notes: form.note || null,
      })
      .eq("tenant_id", tenantId)
      .eq("id", open.data.id);
    if (updated.error) throw updated.error;
    outcome = "updated";
    requestId = open.data.id;
  } else {
    requestId = inserted.data.id;
    const stage = await db
      .from("leads")
      .update({ stage: "appointment_requested" })
      .eq("tenant_id", tenantId)
      .eq("id", leadId)
      .in("stage", ["new", "contacting", "qualified"]);
    if (stage.error) throw stage.error;
  }

  await logEvent(db, {
    tenantId,
    leadId,
    type: outcome === "requested" ? "appointment_requested" : "appointment_change_requested",
    actorType: "lead",
    data: { appointment_request_id: requestId, channel: "booking_page" },
  });
  await createStaffAlert(db, {
    tenantId,
    leadId,
    kind: "appointment_request",
    title: `Visit request from ${firstName} (booking link)`,
    body: `${form.day} ${form.period} — confirm a time in the panel`,
    sms: false,
  });
  return outcome;
}
