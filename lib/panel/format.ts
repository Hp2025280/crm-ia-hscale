import type { Dictionary, Locale } from "@/lib/i18n/dictionaries";

/**
 * Display helpers shared by server and client components. All instants are stored in UTC and
 * shown in the tenant's timezone.
 */

const INTL_LOCALE: Record<Locale, string> = { en: "en-US", pt: "pt-BR" };

export function formatDateTime(iso: string, timeZone: string, locale: Locale): string {
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    timeZone,
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function formatTime(iso: string, timeZone: string, locale: Locale): string {
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

/** A calendar date ("2026-12-09") without shifting it through a timezone. */
export function formatDay(date: string, locale: Locale): string {
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(new Date(`${date}T12:00:00Z`));
}

export function timeAgo(iso: string, t: Dictionary, now: Date = new Date()): string {
  const minutes = Math.round((now.getTime() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return t.time.justNow;
  if (minutes < 60) return t.time.minutesAgo.replace("{n}", String(minutes));
  const hours = Math.round(minutes / 60);
  if (hours < 48) return t.time.hoursAgo.replace("{n}", String(hours));
  return t.time.daysAgo.replace("{n}", String(Math.round(hours / 24)));
}

/** +16175550123 → (617) 555-0123. Other countries are shown as stored. */
/** Cents to "$12,500" (no decimals when whole dollars). */
export function formatMoney(cents: number, locale: string): string {
  return new Intl.NumberFormat(locale === "pt" ? "pt-BR" : "en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

export function formatPhone(e164: string): string {
  const m = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(e164);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : e164;
}

export function leadName(
  lead: { first_name: string | null; last_name: string | null; phone: string },
  fallback?: string,
): string {
  const name = [lead.first_name, lead.last_name].filter(Boolean).join(" ").trim();
  return name || fallback || formatPhone(lead.phone);
}

/**
 * Converts a wall-clock date and time in a timezone to a UTC instant, e.g. 2026-12-09 09:00 in
 * America/New_York → 2026-12-09T14:00:00Z. Handles DST by correcting with the zone's offset at
 * the resulting instant.
 */
export function zonedTimeToUtc(date: string, time: string, timeZone: string): Date {
  const asUtc = new Date(`${date}T${time}:00Z`);
  const offset = zoneOffsetMs(asUtc, timeZone);
  const guess = new Date(asUtc.getTime() - offset);
  const corrected = zoneOffsetMs(guess, timeZone);
  return corrected === offset ? guess : new Date(asUtc.getTime() - corrected);
}

function zoneOffsetMs(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const local = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second"),
  );
  return local - Math.floor(instant.getTime() / 1000) * 1000;
}

/** Dictionary lookup for a value stored as text in the database (falls back to the value). */
export function label<T extends Record<string, string>>(map: T, key: string | null): string {
  if (!key) return "";
  return (map as Record<string, string>)[key] ?? key;
}

/** Today's date (YYYY-MM-DD) in a timezone. */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}
