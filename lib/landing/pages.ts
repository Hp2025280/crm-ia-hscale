import "server-only";

import { z } from "zod";
import { parseGoogleAdsSettings } from "@/lib/ads/settings";
import type { Db } from "@/lib/db/admin";
import { SERVICE_TYPES, type ServiceType } from "@/lib/leads/services";
import { toE164 } from "@/lib/sms/phone";

/**
 * Landing pages for ads. The tenant is resolved from the request host through landing_domains;
 * the page slug only picks a page inside that tenant.
 */

export const landingContentSchema = z.object({
  headline: z.string().min(1).max(120),
  subheadline: z.string().max(300).default(""),
  bullets: z.array(z.string().min(1).max(80)).max(6).default([]),
  cta: z.string().min(1).max(40).default("Request a visit"),
});

export type LandingContent = z.infer<typeof landingContentSchema>;

export type LandingTracking = {
  tagId: string | null;
  leadSendTo: string | null;
  callSendTo: string | null;
};

export type LandingPage = {
  tenantId: string;
  tenantName: string;
  pageId: string;
  slug: string;
  sourceId: string;
  serviceType: ServiceType | null;
  content: LandingContent;
  /** E.164, from tenant_settings.landing (click-to-call). */
  phone: string | null;
  consentVersion: string;
  consentText: string;
  tracking: LandingTracking;
};

/** Host without port, lowercase. */
export function normalizeHost(host: string | null): string | null {
  if (!host) return null;
  const name = host.trim().toLowerCase().replace(/:\d+$/, "");
  return /^[a-z0-9.-]+$/.test(name) ? name : null;
}

export async function tenantForHost(db: Db, host: string | null): Promise<string | null> {
  const name = normalizeHost(host);
  if (!name) return null;
  const { data, error } = await db
    .from("landing_domains")
    .select("tenant_id")
    .eq("host", name)
    .maybeSingle();
  if (error) throw error;
  return data?.tenant_id ?? null;
}

const landingSettingsSchema = z.object({
  phone: z.string().optional(),
  consent_version: z.string().min(1),
});

/**
 * Loads an active page. slug null = the tenant's default page (the oldest active one).
 * Returns null when the host, the page or the tenant's landing settings are missing.
 */
export async function loadLandingPage(
  db: Db,
  host: string | null,
  slug: string | null,
): Promise<LandingPage | null> {
  const tenantId = await tenantForHost(db, host);
  if (!tenantId) return null;

  let query = db
    .from("landing_pages")
    .select("id, slug, source_id, service_type, content")
    .eq("tenant_id", tenantId)
    .eq("is_active", true);
  query = slug ? query.eq("slug", slug) : query.order("created_at").limit(1);
  const page = await query.maybeSingle();
  if (page.error) throw page.error;
  if (!page.data) return null;

  const tenant = await db
    .from("tenants")
    .select("name, status, tenant_settings (consent_texts, google_ads, landing)")
    .eq("id", tenantId)
    .single();
  if (tenant.error) throw tenant.error;
  if (tenant.data.status !== "active" || !tenant.data.tenant_settings) return null;
  const settings = tenant.data.tenant_settings;

  const landing = landingSettingsSchema.safeParse(settings.landing);
  const content = landingContentSchema.safeParse(page.data.content);
  if (!landing.success || !content.success) return null;
  const consentTexts = z.record(z.string(), z.string()).parse(settings.consent_texts);
  const consentText = consentTexts[landing.data.consent_version];
  if (!consentText) return null;

  const ads = parseGoogleAdsSettings(settings.google_ads);
  const tagId = ads?.tag_id ?? null;
  const sendTo = (label: string | undefined) => (tagId && label ? `${tagId}/${label}` : null);

  const serviceType = (SERVICE_TYPES as readonly string[]).includes(page.data.service_type)
    ? (page.data.service_type as ServiceType)
    : null;

  return {
    tenantId,
    tenantName: tenant.data.name,
    pageId: page.data.id,
    slug: page.data.slug,
    sourceId: page.data.source_id,
    serviceType,
    content: content.data,
    phone: landing.data.phone ? toE164(landing.data.phone) : null,
    consentVersion: landing.data.consent_version,
    consentText,
    tracking: {
      tagId,
      leadSendTo: sendTo(ads?.lead_conversion_label),
      callSendTo: sendTo(ads?.call_conversion_label),
    },
  };
}
