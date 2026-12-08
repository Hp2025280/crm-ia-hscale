import "server-only";

import { z } from "zod";
import type { Db } from "@/lib/db/admin";
import { tenantForHost } from "@/lib/landing/pages";
import type { ServiceType } from "@/lib/leads/services";
import { toE164 } from "@/lib/sms/phone";
import { loadTenantContext, type TenantContext } from "@/lib/tenant/settings";

/**
 * Public "Book a visit" (/book) and "Call me back" (/callback) pages on the tenant's landing
 * hosts. The tenant comes from the Host header (landing_domains), never from the page; each
 * page has its own lead source, found by slug inside that tenant.
 */

export const PUBLIC_PAGES = {
  book: "booking-page",
  callback: "callback-page",
} as const;
export type PublicPageKind = keyof typeof PUBLIC_PAGES;

export type PublicPage = {
  kind: PublicPageKind;
  tenant: TenantContext;
  sourceId: string;
  /** E.164 business phone shown on the page. */
  phone: string | null;
  consentVersion: string;
  consentText: string;
  services: { key: ServiceType; name: string }[];
};

const landingSettingsSchema = z.object({
  phone: z.string().optional(),
  consent_version: z.string().min(1),
});

/** null = the host, the source or the consent settings are missing (page shows "not available"). */
export async function loadPublicPage(
  db: Db,
  host: string | null,
  kind: PublicPageKind,
): Promise<PublicPage | null> {
  const tenantId = await tenantForHost(db, host);
  if (!tenantId) return null;

  const [source, settings] = await Promise.all([
    db
      .from("lead_sources")
      .select("id")
      .eq("tenant_id", tenantId)
      .eq("slug", PUBLIC_PAGES[kind])
      .eq("is_active", true)
      .maybeSingle(),
    db.from("tenant_settings").select("landing").eq("tenant_id", tenantId).maybeSingle(),
  ]);
  if (source.error) throw source.error;
  if (settings.error) throw settings.error;
  if (!source.data || !settings.data) return null;

  const landing = landingSettingsSchema.safeParse(settings.data.landing);
  if (!landing.success) return null;

  const tenant = await loadTenantContext(db, tenantId);
  if (tenant.status !== "active") return null;
  const consentText = tenant.settings.consent_texts[landing.data.consent_version];
  if (!consentText) return null;

  return {
    kind,
    tenant,
    sourceId: source.data.id,
    phone: landing.data.phone ? toE164(landing.data.phone) : null,
    consentVersion: landing.data.consent_version,
    consentText,
    services: tenant.settings.services.map((s) => ({ key: s.key, name: s.name })),
  };
}
