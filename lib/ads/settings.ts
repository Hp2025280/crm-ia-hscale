import { z } from "zod";

/** tenant_settings.google_ads. Public ids only: no secrets live here. */
const optionalId = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? v : undefined));

export const googleAdsSettingsSchema = z.object({
  tag_id: z
    .string()
    .regex(/^AW-\d+$/)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  lead_conversion_label: optionalId,
  call_conversion_label: optionalId,
  customer_id: optionalId,
  login_customer_id: optionalId,
  conversion_actions: z
    .object({
      qualified: optionalId,
      appointment_confirmed: optionalId,
      won: optionalId,
    })
    .default({ qualified: undefined, appointment_confirmed: undefined, won: undefined }),
});

export type GoogleAdsSettings = z.infer<typeof googleAdsSettingsSchema>;

export function parseGoogleAdsSettings(value: unknown): GoogleAdsSettings | null {
  const parsed = googleAdsSettingsSchema.safeParse(value ?? {});
  return parsed.success ? parsed.data : null;
}
