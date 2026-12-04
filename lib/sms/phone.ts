import { parsePhoneNumberFromString } from "libphonenumber-js";

/**
 * Normalizes a phone number to E.164 (+15551234567). Numbers without a country code are read
 * as US numbers. Returns null when the number is not valid.
 */
export function toE164(input: string | null | undefined): string | null {
  if (!input) return null;
  const parsed = parsePhoneNumberFromString(input.trim(), "US");
  if (!parsed || !parsed.isValid()) return null;
  return parsed.number;
}

/** Last 4 digits only — safe to show in staff alerts and logs. */
export function maskPhone(e164: string): string {
  return `***-***-${e164.slice(-4)}`;
}
