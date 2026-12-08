import "server-only";

import { z } from "zod";
import { SERVICE_TYPES } from "@/lib/leads/services";
import type { Db } from "@/lib/db/admin";
import { businessHoursSchema, timeWindowSchema } from "@/lib/sms/time-windows";
import { automationsSchema, cadenceSchema } from "@/lib/tenant/editable";

/** Validated view of tenant_settings (jsonb columns are checked here, not trusted). */
const serviceSchema = z.object({
  key: z.enum(SERVICE_TYPES),
  name: z.string().min(1),
  questions: z.array(z.string().min(1)),
});

const faqSchema = z.object({ topic: z.string().min(1), answer: z.string().min(1) });

const tenantSettingsSchema = z.object({
  business_hours: businessHoursSchema,
  services: z.array(serviceSchema),
  service_zips: z.array(z.string().regex(/^\d{5}$/)),
  faq: z.array(faqSchema),
  tone: z.string(),
  quiet_hours: timeWindowSchema,
  templates: z.record(z.string(), z.string()),
  consent_texts: z.record(z.string(), z.string()),
  approved_offer_text: z.string(),
  cadence: cadenceSchema,
  automations: automationsSchema,
});

export type TenantSettings = z.infer<typeof tenantSettingsSchema>;
export type TenantService = z.infer<typeof serviceSchema>;

export type TenantContext = {
  id: string;
  name: string;
  timezone: string;
  status: string;
  aiEnabled: boolean;
  settings: TenantSettings;
};

export class TenantConfigError extends Error {
  override name = "TenantConfigError";
}

export async function loadTenantContext(db: Db, tenantId: string): Promise<TenantContext> {
  const { data, error } = await db
    .from("tenants")
    .select(
      "id, name, timezone, status, ai_enabled, tenant_settings (business_hours, services, service_zips, faq, tone, quiet_hours, templates, consent_texts, approved_offer_text, cadence, automations)",
    )
    .eq("id", tenantId)
    .single();
  if (error) throw error;

  const parsed = tenantSettingsSchema.safeParse(data.tenant_settings);
  if (!parsed.success) {
    throw new TenantConfigError(
      `tenant_settings of ${tenantId} is invalid: ${parsed.error.issues
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("; ")}`,
    );
  }

  return {
    id: data.id,
    name: data.name,
    timezone: data.timezone,
    status: data.status,
    aiEnabled: data.ai_enabled,
    settings: parsed.data,
  };
}
