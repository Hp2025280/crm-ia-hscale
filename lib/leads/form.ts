import "server-only";

import { createHash } from "node:crypto";
import { z } from "zod";
import { type Attribution, attributionSchema } from "@/lib/leads/attribution";
import { SERVICE_TYPES, type ServiceType } from "@/lib/leads/services";
import { inngest } from "@/inngest/client";
import { leadCreated } from "@/inngest/events";
import type { Db } from "@/lib/db/admin";
import { findOrCreateLead, getOrCreateConversation, logEvent } from "@/lib/leads/records";
import { assessLeadSpam } from "@/lib/leads/spam";
import { toE164 } from "@/lib/sms/phone";
import { loadTenantContext } from "@/lib/tenant/settings";

/**
 * Lead form submissions. The tenant always comes from the server: the key in the URL
 * (/api/leads/<key>) or the landing page host (landing_domains), never from a form field.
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
  service_type: z.enum(SERVICE_TYPES).optional(),
  message: optionalText(1000),
  // The checkbox must be checked. Forms may send true, "true", "on" or "yes".
  consent: z.union([z.literal(true), z.enum(["true", "on", "yes"])]),
  consent_version: z.string().trim().min(1).max(50),
  page_url: z.url().max(500).optional(),
});

export type LeadFormInput = z.input<typeof leadFormSchema>;

/**
 * Same fields, sent server to server by the company's own site (e.g. the WordPress plugin).
 * The site form may have no SMS consent checkbox: then no consent is recorded and automated
 * texts stay blocked for the lead (lib/sms/send.ts). The visitor's IP and user agent come
 * from the site, since the request itself comes from the site's server.
 */
export const siteLeadSchema = leadFormSchema.extend({
  consent: z.union([z.boolean(), z.enum(["true", "on", "yes", "false", ""])]).optional(),
  consent_version: z.string().trim().max(50).optional(),
  client_ip: z.union([z.ipv4(), z.ipv6()]).optional().or(z.literal("").transform(() => undefined)),
  client_user_agent: optionalText(500),
});

export type LeadFormResult =
  | { ok: true; leadId: string; created: boolean }
  | { ok: false; status: 400 | 404; error: string; fields?: string[] };

export function hashFormKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

type RequestMeta = { ip: string | null; userAgent: string | null };

type LeadFields = Omit<z.output<typeof leadFormSchema>, "consent" | "consent_version">;

/** POST /api/leads/<key>: the key identifies the tenant and the lead source. */
export async function handleLeadForm(
  db: Db,
  args: { key: string; payload: unknown } & RequestMeta,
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
  return submitLeadForm(db, {
    tenantId: source.data.tenant_id,
    sourceId: source.data.id,
    payload: args.payload,
    ip: args.ip,
    userAgent: args.userAgent,
  });
}

/** POST /api/integrations/site-lead: the secret in the Authorization header identifies the source. */
export async function handleSiteLead(
  db: Db,
  args: { secret: string; payload: unknown },
): Promise<LeadFormResult | { ok: false; status: 401; error: string }> {
  if (!args.secret) return { ok: false, status: 401, error: "Missing key" };
  const source = await db
    .from("lead_sources")
    .select("id, tenant_id")
    .eq("server_key_hash", hashFormKey(args.secret))
    .eq("kind", "web_form")
    .eq("is_active", true)
    .maybeSingle();
  if (source.error) throw source.error;
  if (!source.data) return { ok: false, status: 401, error: "Unknown key" };

  const parsed = siteLeadSchema.safeParse(args.payload);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: "Invalid form data",
      fields: [...new Set(parsed.error.issues.map((i) => String(i.path[0] ?? "")))],
    };
  }
  const { consent, consent_version, client_ip, client_user_agent, ...fields } = parsed.data;
  const consented = consent === true || consent === "true" || consent === "on" || consent === "yes";
  return submitLeadForm(db, {
    tenantId: source.data.tenant_id,
    sourceId: source.data.id,
    payload: args.payload,
    ip: client_ip ?? null,
    userAgent: client_user_agent ?? null,
    parsed: {
      ...fields,
      consentVersion: consented && consent_version ? consent_version : null,
    },
  });
}

/**
 * Shared core of every lead form: validates, creates or updates the lead, stores the consent
 * proof and the ad attribution, and starts the new-lead flow. Callers resolve the tenant.
 */
export async function submitLeadForm(
  db: Db,
  args: {
    tenantId: string;
    sourceId: string;
    payload: unknown;
    defaultServiceType?: ServiceType;
    /** Already validated by a caller with its own schema (server-to-server intake). */
    parsed?: LeadFields & { consentVersion: string | null };
  } & RequestMeta,
): Promise<LeadFormResult> {
  const { tenantId, sourceId } = args;

  let form: LeadFields & { consentVersion: string | null };
  if (args.parsed) {
    form = args.parsed;
  } else {
    const parsed = leadFormSchema.safeParse(args.payload);
    if (!parsed.success) {
      return {
        ok: false,
        status: 400,
        error: "Invalid form data",
        fields: [...new Set(parsed.error.issues.map((i) => String(i.path[0] ?? "")))],
      };
    }
    // The schema only accepts a checked box, so the version is always recorded here.
    form = { ...parsed.data, consentVersion: parsed.data.consent_version };
  }

  const phone = toE164(form.phone);
  if (!phone) return { ok: false, status: 400, error: "Invalid phone number", fields: ["phone"] };

  // The legal text stored as proof is the server's copy for that version, never the client's.
  // No version = the form had no consent checkbox: the lead is saved without consent.
  const tenant = await loadTenantContext(db, tenantId);
  const consentText = form.consentVersion ? tenant.settings.consent_texts[form.consentVersion] : null;
  if (form.consentVersion && !consentText) {
    return {
      ok: false,
      status: 400,
      error: "Unknown consent version",
      fields: ["consent_version"],
    };
  }

  const { lead, created } = await findOrCreateLead(db, tenantId, phone, {
    source_id: sourceId,
    first_name: form.first_name,
    last_name: form.last_name ?? null,
    email: form.email ?? null,
    address_line1: form.address_line1 ?? null,
    city: form.city ?? null,
    state: form.state ?? null,
    zip: form.zip ?? null,
    service_type: form.service_type ?? args.defaultServiceType ?? "unknown",
  });
  await getOrCreateConversation(db, tenantId, lead.id);

  if (consentText && form.consentVersion) {
    const consent = await db.from("consents").insert({
      tenant_id: tenantId,
      lead_id: lead.id,
      source_id: sourceId,
      phone,
      channels: ["sms", "calls"],
      consent_text: consentText,
      consent_text_version: form.consentVersion,
      captured_at: new Date().toISOString(),
      ip: args.ip,
      user_agent: args.userAgent?.slice(0, 500) ?? null,
      page_url: form.page_url ?? null,
    });
    if (consent.error) throw consent.error;
  }

  const attribution = parseAttribution(args.payload);
  if (attribution) {
    const inserted = await db.from("lead_attributions").insert({
      tenant_id: tenantId,
      lead_id: lead.id,
      source_id: sourceId,
      ...attribution,
    });
    if (inserted.error) throw inserted.error;
  }

  // Spam signals are judged once, when the lead is created by this submission.
  const spamSignals = created
    ? assessLeadSpam({
        userAgent: args.userAgent,
        zip: form.zip,
        serviceZips: tenant.settings.service_zips,
      })
    : [];

  await logEvent(db, {
    tenantId,
    leadId: lead.id,
    type: created ? "lead_created" : "form_resubmitted",
    actorType: "lead",
    data: {
      channel: "web_form",
      has_message: Boolean(form.message),
      sms_consent: Boolean(consentText),
      utm_campaign: attribution?.utm_campaign ?? null,
      has_click_id: Boolean(attribution?.gclid || attribution?.gbraid || attribution?.wbraid),
      spam_signals: spamSignals.length > 0 ? spamSignals.join(",") : null,
    },
  });

  if (form.message || spamSignals.length > 0) {
    // Free text from the form is kept as qualification context (not as an SMS).
    const updated = await db
      .from("leads")
      .update({
        qualification: {
          ...asObject(lead.qualification),
          ...(form.message ? { form_message: form.message } : {}),
          ...(spamSignals.length > 0 ? { spam_signals: spamSignals } : {}),
        },
      })
      .eq("tenant_id", tenantId)
      .eq("id", lead.id);
    if (updated.error) throw updated.error;
  }

  if (created) {
    await inngest.send(
      leadCreated.create(
        { tenantId, leadId: lead.id, sourceId: sourceId },
        { id: `lead-created-${lead.id}` },
      ),
    );
  }
  return { ok: true, leadId: lead.id, created };
}

/**
 * Attribution is best effort: a malformed field is dropped instead of rejecting the lead.
 * Returns null when nothing was sent.
 */
export function parseAttribution(payload: unknown): Attribution | null {
  const raw = asObject(payload);
  const result: Record<string, unknown> = {};
  for (const [key, schema] of Object.entries(attributionSchema.shape)) {
    const parsed = schema.safeParse(raw[key]);
    if (parsed.success && parsed.data !== undefined) result[key] = parsed.data;
  }
  return Object.keys(result).length > 0 ? (result as Attribution) : null;
}

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
