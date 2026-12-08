import { describe, expect, it } from "vitest";
import { confirmationVars } from "@/lib/appointments/confirmation";
import { DICTIONARIES } from "@/lib/i18n/dictionaries";
import { formatPhone, timeAgo, todayIn, zonedTimeToUtc } from "@/lib/panel/format";
import { renderTemplate } from "@/lib/sms/templates";

describe("zonedTimeToUtc", () => {
  it("converts New York wall-clock time in winter (UTC-5) and summer (UTC-4)", () => {
    expect(zonedTimeToUtc("2026-12-09", "09:00", "America/New_York").toISOString()).toBe(
      "2026-12-09T14:00:00.000Z",
    );
    expect(zonedTimeToUtc("2027-07-01", "09:00", "America/New_York").toISOString()).toBe(
      "2027-07-01T13:00:00.000Z",
    );
  });

  it("handles the DST switch day", () => {
    // 2027-03-14: clocks jump from 2:00 to 3:00 in New York.
    expect(zonedTimeToUtc("2027-03-14", "10:00", "America/New_York").toISOString()).toBe(
      "2027-03-14T14:00:00.000Z",
    );
  });

  it("todayIn uses the company's timezone, not UTC", () => {
    expect(todayIn("America/New_York", new Date("2026-12-08T03:00:00Z"))).toBe("2026-12-07");
  });
});

describe("panel display helpers", () => {
  it("formats US numbers and leaves others as stored", () => {
    expect(formatPhone("+16175550123")).toBe("(617) 555-0123");
    expect(formatPhone("+5511999998888")).toBe("+5511999998888");
  });

  it("time ago in both languages", () => {
    const now = new Date("2026-12-07T12:00:00Z");
    expect(timeAgo("2026-12-07T11:30:00Z", DICTIONARIES.en, now)).toBe("30 min ago");
    expect(timeAgo("2026-12-07T09:00:00Z", DICTIONARIES.pt, now)).toBe("há 3 h");
  });

  it("both languages have the same keys", () => {
    const keys = (o: object, prefix = ""): string[] =>
      Object.entries(o).flatMap(([k, v]) =>
        typeof v === "object" && v !== null ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`],
      );
    expect(keys(DICTIONARIES.pt).sort()).toEqual(keys(DICTIONARIES.en).sort());
  });
});

describe("appointment confirmation SMS", () => {
  const template =
    "Hi {first_name}, your High Flow appointment is confirmed for {date}, between {start} and {end}, at {address}. If you need to reschedule, just reply to this message. Thank you!";

  it("renders date and times in the company's timezone", () => {
    const vars = confirmationVars(
      { first_name: "Maria", address_line1: "12 Main St", city: "Boston", state: "MA" },
      new Date("2026-12-09T14:00:00Z"),
      new Date("2026-12-09T16:00:00Z"),
      "America/New_York",
    );
    expect(renderTemplate(template, vars)).toBe(
      "Hi Maria, your High Flow appointment is confirmed for Wednesday, December 9, between 9:00 AM and 11:00 AM, at 12 Main St, Boston, MA. If you need to reschedule, just reply to this message. Thank you!",
    );
  });

  it("refuses to render without an address", () => {
    const vars = confirmationVars(
      { first_name: "Maria", address_line1: null, city: "Boston", state: "MA" },
      new Date("2026-12-09T14:00:00Z"),
      new Date("2026-12-09T16:00:00Z"),
      "America/New_York",
    );
    expect(() => renderTemplate(template, vars)).toThrow(/address/);
  });
});
