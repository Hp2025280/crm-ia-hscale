import "server-only";

import { createHash } from "node:crypto";
import { z } from "zod";
import { inngest } from "@/inngest/client";
import { leadCreated } from "@/inngest/events";
import type { Db } from "@/lib/db/admin";
import { findOrCreateLead, getOrCreateConversation, logEvent } from "@/lib/leads/records";
import { toE164 } from "@/lib/sms/phone";
import { loadTenantContext } from "@/lib/tenant/settings";

/**
 * Lead form submissions (landing pages). The tenant comes from the key in the URL
 * (/api/leads/<key>), never from a field in the form.
 */

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : undefined));

export const leadFormSchema = z.object({
  first_name: z.string().trim().min(1).max(80),
  last_name: optionalText(80),
  phone: z.string().trim().min(7).max(30),
  email: z
    .email()
    .max(200)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  address_line1: optionalText(200),
  city: optionalText(100),
  state: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{2}$/)
    .transform((s) => s.toUpperCase())
    .optional()
    .or(z.literal("").transform(() => undefined)),
  zip: z
    .string()
    .trim()
    .regex(/^\d{5}(-\d{4})?$/)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  service_type: z
    .enum(["repair", "replacement", "new_installation", "maintenance", "duct_cleaning", "other"])
    .optional(),
  message: optionalText(1000),
  // The checkbox must be checked. Forms may send true, "true", "on" or "yes".
  consent: z.union([z.literal(true), z.enum(["true", "on", "yes"])]),
  consent_version: z.string().trim().min(1).max(50),
  page_url: z.url().max(500).optional(),
});

export type LeadFormInput = z.input<typeof leadFormSchema>;

export type LeadFormResult =
  | { ok: true; leadId: string; created: boolean }
  | { ok: false; status: 400 | 404; error: string; fields?: string[] };

export function hashFormKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

export async function handleLeadForm(
  db: Db,
  args: { key: string; payload: unknown; ip: string | null; userAgent: string | null },
): Promise<LeadFormResult> {
  const source = await db
    .from("lead_sources")
    .select("id, tenant_id")
    .eq("public_key_hash", hashFormKey(args.key))
    .eq("kind", "web_form")
    .eq("is_active", true)
    .maybeSingle();
  if (source.error) throw source.error;
  if (!source.data) return { ok: false, status: 404, error: "Unknown form" };
  const tenantId = source.data.tenant_id;

  const parsed = leadFormSchema.safeParse(args.payload);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: "Invalid form data",
      fields: [...new Set(parsed.error.issues.map((i) => String(i.path[0] ?? "")))],
    };
  }
  const form = parsed.data;

  const phone = toE164(form.phone);
  if (!phone) return { ok: false, status: 400, error: "Invalid phone number", fields: ["phone"] };

  // The legal text stored as proof is the server's copy for that version, never the client's.
  const tenant = await loadTenantContext(db, tenantId);
  const consentText = tenant.settings.consent_texts[form.consent_version];
  if (!consentText) {
    return {
      ok: false,
      status: 400,
      error: "Unknown consent version",
      fields: ["consent_version"],
    };
  }

  const { lead, created } = await findOrCreateLead(db, tenantId, phone, {
    source_id: source.data.id,
    first_name: form.first_name,
    last_name: form.last_name ?? null,
    email: form.email ?? null,
    address_line1: form.address_line1 ?? null,
    city: form.city ?? null,
    state: form.state ?? null,
    zip: form.zip ?? null,
    service_type: form.service_type ?? "unknown",
  });
  await getOrCreateConversation(db, tenantId, lead.id);

  const consent = await db.from("consents").insert({
    tenant_id: tenantId,
    lead_id: lead.id,
    source_id: source.data.id,
    phone,
    channels: ["sms", "calls"],
    consent_text: consentText,
    consent_text_version: form.consent_version,
    captured_at: new Date().toISOString(),
    ip: args.ip,
    user_agent: args.userAgent?.slice(0, 500) ?? null,
    page_url: form.page_url ?? null,
  });
  if (consent.error) throw consent.error;

  await logEvent(db, {
    tenantId,
    leadId: lead.id,
    type: created ? "lead_created" : "form_resubmitted",
    actorType: "lead",
    data: { channel: "web_form", has_message: Boolean(form.message) },
  });

  if (form.message) {
    // Free text from the form is kept as qualification context (not as an SMS).
    await db
      .from("leads")
      .update({ qualification: { ...asObject(lead.qualification), form_message: form.message } })
      .eq("tenant_id", tenantId)
      .eq("id", lead.id);
  }

  if (created) {
    await inngest.send(
      leadCreated.create(
        { tenantId, leadId: lead.id, sourceId: source.data.id },
        { id: `lead-created-${lead.id}` },
      ),
    );
  }
  return { ok: true, leadId: lead.id, created };
}

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
