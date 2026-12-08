import { describe, expect, it } from "vitest";
import { bookingDays, periodsFor, splitName } from "@/lib/landing/booking";
import { PUBLIC_TEXT } from "@/lib/i18n/public";
import type { BusinessHours } from "@/lib/sms/time-windows";

const weekdays = { start: "08:00", end: "17:00" };
const HOURS: BusinessHours = {
  timezone: "America/New_York",
  weekly: {
    mon: [weekdays],
    tue: [weekdays],
    wed: [weekdays],
    thu: [weekdays],
    fri: [weekdays],
    sat: [{ start: "08:00", end: "12:00" }],
    sun: [],
  },
};

describe("public booking page", () => {
  it("offers open days starting tomorrow in the company's timezone", () => {
    // Monday 2026-12-07 23:30 New York = Tuesday 04:30 UTC: tomorrow is still Tuesday the 8th.
    const now = new Date("2026-12-08T04:30:00Z");
    const days = bookingDays(now, HOURS, 7);
    expect(days[0]).toBe("2026-12-08");
    expect(days).not.toContain("2026-12-13"); // Sunday is closed
    expect(days).toContain("2026-12-12"); // Saturday morning is open
    expect(days).toHaveLength(7);
  });

  it("only offers periods with someone on duty", () => {
    expect(periodsFor(HOURS, "2026-12-08")).toEqual(["morning", "afternoon"]);
    expect(periodsFor(HOURS, "2026-12-12")).toEqual(["morning"]);
    expect(periodsFor(HOURS, "2026-12-13")).toEqual([]);
  });

  it("offers nothing when the company has no hours", () => {
    const closed = Object.fromEntries(
      Object.keys(HOURS.weekly).map((d) => [d, []]),
    ) as unknown as BusinessHours["weekly"];
    expect(bookingDays(new Date(), { timezone: "America/New_York", weekly: closed })).toEqual([]);
  });

  it("splits the single name field", () => {
    expect(splitName("  Maria  da Silva ")).toEqual({ first: "Maria", last: "da Silva" });
    expect(splitName("Cher")).toEqual({ first: "Cher", last: undefined });
  });

  it("never promises a booked time", () => {
    for (const tx of Object.values(PUBLIC_TEXT)) {
      expect(tx.doneBookText).toContain("{when}");
      expect(tx.doneBookText.toLowerCase()).toMatch(/confirm/);
    }
  });
});
