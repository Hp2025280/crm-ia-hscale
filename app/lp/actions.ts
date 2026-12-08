"use server";

import { headers } from "next/headers";
import { createSupabaseAdminClient } from "@/lib/db/admin";
import { loadLandingPage } from "@/lib/landing/pages";
import { ATTRIBUTION_FIELDS } from "@/lib/leads/attribution";
import { submitLeadForm } from "@/lib/leads/form";

export type LandingFormState =
  | { status: "idle" }
  | { status: "ok"; conversionId: string | null }
  | { status: "error"; fields: string[] };

const FORM_FIELDS = [
  "first_name",
  "last_name",
  "phone",
  "email",
  "zip",
  "service_type",
  "message",
  "consent",
  "consent_version",
  ...ATTRIBUTION_FIELDS,
] as const;

export async function submitLanding(
  _prev: LandingFormState,
  formData: FormData,
): Promise<LandingFormState> {
  // Honeypot: real visitors never see this field. Pretend it worked.
  if (formData.get("website")) return { status: "ok", conversionId: null };

  const h = await headers();
  const db = createSupabaseAdminClient();
  // The tenant comes from the Host header; the slug only picks the page inside it.
  const slug = formData.get("page");
  const page = await loadLandingPage(db, h.get("host"), typeof slug === "string" ? slug : null);
  if (!page) return { status: "error", fields: ["page"] };

  const payload: Record<string, string | undefined> = {};
  for (const field of FORM_FIELDS) {
    const value = formData.get(field);
    if (typeof value === "string" && value !== "") payload[field] = value;
  }
  // Consent proof always uses the version this page shows, never one sent by the browser.
  payload.consent_version = page.consentVersion;
  if (!payload.service_type) payload.service_type = page.serviceType ?? undefined;

  const result = await submitLeadForm(db, {
    tenantId: page.tenantId,
    sourceId: page.sourceId,
    payload,
    ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() || null,
    userAgent: h.get("user-agent"),
  });
  if (!result.ok) return { status: "error", fields: result.fields ?? [] };
  return { status: "ok", conversionId: result.created ? result.leadId : null };
}
