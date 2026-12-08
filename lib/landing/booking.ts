import { type BusinessHours, localParts } from "@/lib/sms/time-windows";

/**
 * Public "Book a visit" page (Plenum). The customer picks a day and a period; that is only a
 * preference — a human confirms the exact time in the panel. Pure functions, "now" passed in.
 */

export const BOOKING_PERIODS = ["morning", "afternoon"] as const;
export type BookingPeriod = (typeof BOOKING_PERIODS)[number];

export const CALLBACK_TIMES = ["asap", "morning", "afternoon", "evening"] as const;
export type CallbackTime = (typeof CALLBACK_TIMES)[number];

const WEEK = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
const NOON = 12 * 60;

const minutes = (hhmm: string) => {
  const [h = "0", m = "0"] = hhmm.split(":");
  return Number(h) * 60 + Number(m);
};

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function weekday(date: string): (typeof WEEK)[number] {
  return WEEK[new Date(`${date}T12:00:00Z`).getUTCDay()] ?? "sun";
}

/** Periods with someone on duty that day (morning = before noon, afternoon = after). */
export function periodsFor(hours: BusinessHours, date: string): BookingPeriod[] {
  const windows = hours.weekly[weekday(date)] ?? [];
  const out: BookingPeriod[] = [];
  if (windows.some((w) => minutes(w.start) < NOON)) out.push("morning");
  if (windows.some((w) => minutes(w.end) > NOON)) out.push("afternoon");
  return out;
}

/**
 * Open days offered on the page, starting tomorrow in the company's timezone (same-day visits
 * are arranged by phone). Days without business hours are skipped; looks ahead 21 days.
 */
export function bookingDays(now: Date, hours: BusinessHours, count = 10): string[] {
  const today = localParts(now, hours.timezone).date;
  const days: string[] = [];
  for (let i = 1; i <= 21 && days.length < count; i++) {
    const date = addDays(today, i);
    if (periodsFor(hours, date).length) days.push(date);
  }
  return days;
}

/** "John Smith" → first and last name (the form has one name field, like Plenum). */
export function splitName(full: string): { first: string; last: string | undefined } {
  const parts = full.trim().split(/\s+/);
  const first = parts.shift() ?? "";
  return { first, last: parts.length ? parts.join(" ") : undefined };
}
