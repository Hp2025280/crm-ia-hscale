import { z } from "zod";

/**
 * Ad click and campaign data captured on landing pages. Shared by the browser script that stores
 * it (first-party cookie, 90 days) and the server that validates and records it.
 */

export const ATTRIBUTION_COOKIE = "plenum_attr";
export const ATTRIBUTION_MAX_AGE_DAYS = 90;

/** URL parameters read from the ad click. */
export const CLICK_PARAMS = ["gclid", "gbraid", "wbraid"] as const;
export const UTM_PARAMS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
] as const;

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : undefined));

// Click ids are opaque tokens from Google; reject anything that is not URL-safe.
const clickId = z
  .string()
  .trim()
  .max(300)
  .regex(/^[A-Za-z0-9_\-.~]*$/)
  .optional()
  .transform((v) => (v ? v : undefined));

export const attributionSchema = z.object({
  gclid: clickId,
  gbraid: clickId,
  wbraid: clickId,
  utm_source: text(200),
  utm_medium: text(200),
  utm_campaign: text(200),
  utm_term: text(200),
  utm_content: text(200),
  landing_url: z
    .url()
    .max(1000)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  referrer: z
    .url()
    .max(1000)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  first_seen_at: z.iso
    .datetime()
    .optional()
    .or(z.literal("").transform(() => undefined)),
});

export type Attribution = z.output<typeof attributionSchema>;
export const ATTRIBUTION_FIELDS = Object.keys(attributionSchema.shape) as (keyof Attribution)[];

export function hasAttribution(a: Attribution): boolean {
  return ATTRIBUTION_FIELDS.some((key) => a[key] !== undefined);
}

export function hasClickId(a: Pick<Attribution, "gclid" | "gbraid" | "wbraid">): boolean {
  return Boolean(a.gclid || a.gbraid || a.wbraid);
}
