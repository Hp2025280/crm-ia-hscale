import { z } from "zod";

/**
 * Time rules in a given IANA timezone: TCPA quiet hours (lead's local time) and the tenant's
 * business hours. Pure functions — "now" is always passed in, so they are easy to test.
 */

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export const timeWindowSchema = z.object({ start: hhmm, end: hhmm });
export type TimeWindow = z.infer<typeof timeWindowSchema>;

const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
type Day = (typeof DAYS)[number];

export const businessHoursSchema = z.object({
  timezone: z.string().min(1),
  weekly: z.record(z.enum(DAYS), z.array(timeWindowSchema)),
});
export type BusinessHours = z.infer<typeof businessHoursSchema>;

function toMinutes(value: string): number {
  const [h = "0", m = "0"] = value.split(":");
  return Number(h) * 60 + Number(m);
}

/** Wall-clock parts of an instant in a timezone. */
export function localParts(
  now: Date,
  timeZone: string,
): { day: Day; minutes: number; date: string } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const day = get("weekday").toLowerCase().slice(0, 3) as Day;
  return {
    day,
    minutes: Number(get("hour")) * 60 + Number(get("minute")),
    date: `${get("year")}-${get("month")}-${get("day")}`,
  };
}

function inWindow(minutes: number, window: TimeWindow): boolean {
  return minutes >= toMinutes(window.start) && minutes < toMinutes(window.end);
}

/** True when automated messages may be sent now (lead's local time). */
export function isWithinQuietHoursWindow(now: Date, timeZone: string, window: TimeWindow): boolean {
  return inWindow(localParts(now, timeZone).minutes, window);
}

export function isWithinBusinessHours(now: Date, hours: BusinessHours): boolean {
  const { day, minutes } = localParts(now, hours.timezone);
  return (hours.weekly[day] ?? []).some((w) => inWindow(minutes, w));
}

/**
 * Next instant (>= now) that falls inside one of the given daily windows. Scans minute
 * boundaries forward up to 8 days; returns null if the schedule has no open window.
 */
function nextInstantInside(
  now: Date,
  timeZone: string,
  windowsFor: (day: Day) => TimeWindow[],
): Date | null {
  const start = localParts(now, timeZone);
  if (windowsFor(start.day).some((w) => inWindow(start.minutes, w))) return now;

  // Walk forward in 15-minute steps (windows start on quarter hours in practice), then refine.
  const step = 15 * 60_000;
  let t = new Date(Math.ceil(now.getTime() / step) * step);
  const limit = now.getTime() + 8 * 24 * 60 * 60_000;
  while (t.getTime() <= limit) {
    const p = localParts(t, timeZone);
    if (windowsFor(p.day).some((w) => inWindow(p.minutes, w))) {
      // Refine back to the exact minute the window opened.
      let exact = t;
      for (let back = 1; back <= 15; back++) {
        const candidate = new Date(t.getTime() - back * 60_000);
        if (candidate.getTime() < now.getTime()) break;
        const cp = localParts(candidate, timeZone);
        if (!windowsFor(cp.day).some((w) => inWindow(cp.minutes, w))) break;
        exact = candidate;
      }
      return exact;
    }
    t = new Date(t.getTime() + step);
  }
  return null;
}

export function nextQuietHoursOpening(
  now: Date,
  timeZone: string,
  window: TimeWindow,
): Date | null {
  return nextInstantInside(now, timeZone, () => [window]);
}

export function nextBusinessOpening(now: Date, hours: BusinessHours): Date | null {
  return nextInstantInside(now, hours.timezone, (day) => hours.weekly[day] ?? []);
}
