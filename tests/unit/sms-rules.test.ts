import { describe, expect, it } from "vitest";
import { exactKeyword, fromTwilioOptOutType, isNaturalLanguageOptOut } from "@/lib/sms/keywords";
import { toE164 } from "@/lib/sms/phone";
import { TemplateError, getTemplate, renderTemplate } from "@/lib/sms/templates";
import {
  isWithinBusinessHours,
  isWithinQuietHoursWindow,
  nextBusinessOpening,
  nextQuietHoursOpening,
  type BusinessHours,
} from "@/lib/sms/time-windows";

describe("compliance keywords", () => {
  it.each(["STOP", "stop", " Stop. ", "UNSUBSCRIBE", "cancel", "Quit!", "stop all"])(
    "%s is a STOP keyword",
    (body) => expect(exactKeyword(body)).toBe("stop"),
  );

  it.each([
    ["START", "start"],
    ["unstop", "start"],
    ["HELP", "help"],
    ["info", "help"],
  ] as const)("%s -> %s", (body, expected) => expect(exactKeyword(body)).toBe(expected));

  it.each(["Yes", "stop by tomorrow?", "my AC won't stop running", "Can you help me?"])(
    "%s is not a keyword",
    (body) => expect(exactKeyword(body)).toBeNull(),
  );

  it("maps Twilio OptOutType", () => {
    expect(fromTwilioOptOutType("STOP")).toBe("stop");
    expect(fromTwilioOptOutType("START")).toBe("start");
    expect(fromTwilioOptOutType("HELP")).toBe("help");
    expect(fromTwilioOptOutType(undefined)).toBeNull();
  });
});

describe("natural-language opt-out (EN/PT)", () => {
  it.each([
    "Please stop texting me",
    "don't text me anymore",
    "Remove me from your list",
    "no more texts please",
    "leave me alone",
    "pare de me mandar mensagem",
    "Não quero mais receber mensagens",
    "nao me mande mais nada",
    "me tire dessa lista",
  ])("detects: %s", (body) => expect(isNaturalLanguageOptOut(body)).toBe(true));

  it.each([
    "My AC won't stop making noise",
    "The heater stopped working yesterday",
    "Can you stop by on Monday?",
    "I don't know the age of the system",
    "Não está funcionando",
  ])("ignores: %s", (body) => expect(isNaturalLanguageOptOut(body)).toBe(false));
});

describe("phone numbers", () => {
  it("normalizes US numbers to E.164", () => {
    expect(toE164("(617) 555-0123")).toBe("+16175550123");
    expect(toE164("617.555.0123")).toBe("+16175550123");
    expect(toE164("+1 617 555 0123")).toBe("+16175550123");
  });
  it("rejects invalid numbers", () => {
    expect(toE164("12345")).toBeNull();
    expect(toE164("")).toBeNull();
    expect(toE164(null)).toBeNull();
  });
});

describe("templates", () => {
  it("fills placeholders and defaults the first name", () => {
    expect(renderTemplate("Hi {first_name}, thanks.", { first_name: "Ana" })).toBe(
      "Hi Ana, thanks.",
    );
    expect(renderTemplate("Hi {first_name}, thanks.", { first_name: null })).toBe(
      "Hi there, thanks.",
    );
  });
  it("never renders with a missing value", () => {
    expect(() => renderTemplate("Confirmed for {date}", {})).toThrow(TemplateError);
  });
  it("refuses templates pending review", () => {
    expect(() => getTemplate({ emergency: "PENDING REVIEW - x" }, "emergency")).toThrow(
      /pending review/,
    );
    expect(() => getTemplate({}, "missing")).toThrow(/not configured/);
  });
});

const NY = "America/New_York";
const quiet = { start: "08:00", end: "21:00" };
const hours: BusinessHours = {
  timezone: NY,
  weekly: {
    mon: [{ start: "08:00", end: "15:00" }],
    tue: [{ start: "08:00", end: "15:00" }],
    wed: [{ start: "08:00", end: "15:00" }],
    thu: [{ start: "08:00", end: "15:00" }],
    fri: [{ start: "08:00", end: "15:00" }],
    sat: [],
    sun: [],
  },
};

describe("quiet hours (lead local time)", () => {
  it("allows 12:00 and blocks 22:00 / 07:59 in New York", () => {
    expect(isWithinQuietHoursWindow(new Date("2026-12-04T17:00:00Z"), NY, quiet)).toBe(true); // 12:00
    expect(isWithinQuietHoursWindow(new Date("2026-12-05T03:00:00Z"), NY, quiet)).toBe(false); // 22:00
    expect(isWithinQuietHoursWindow(new Date("2026-12-04T12:59:00Z"), NY, quiet)).toBe(false); // 07:59
  });
  it("uses the lead's timezone, not the server's", () => {
    // 17:30 UTC = 12:30 New York but 09:30 Los Angeles; 13:30 UTC = 05:30 Los Angeles.
    expect(
      isWithinQuietHoursWindow(new Date("2026-12-04T13:30:00Z"), "America/Los_Angeles", quiet),
    ).toBe(false);
    expect(isWithinQuietHoursWindow(new Date("2026-12-04T13:30:00Z"), NY, quiet)).toBe(true);
  });
  it("finds the next opening (08:00 next morning)", () => {
    const next = nextQuietHoursOpening(new Date("2026-12-05T03:00:00Z"), NY, quiet);
    expect(next?.toISOString()).toBe("2026-12-05T13:00:00.000Z");
  });
});

describe("business hours", () => {
  it("Friday 10:00 is open, Friday 16:00 and Saturday are closed", () => {
    expect(isWithinBusinessHours(new Date("2026-12-04T15:00:00Z"), hours)).toBe(true);
    expect(isWithinBusinessHours(new Date("2026-12-04T21:00:00Z"), hours)).toBe(false);
    expect(isWithinBusinessHours(new Date("2026-12-05T15:00:00Z"), hours)).toBe(false);
  });
  it("a lead on Friday night is called Monday 08:00", () => {
    const next = nextBusinessOpening(new Date("2026-12-05T01:00:00Z"), hours);
    expect(next?.toISOString()).toBe("2026-12-07T13:00:00.000Z");
  });
  it("returns now when already open", () => {
    const now = new Date("2026-12-04T15:00:00Z");
    expect(nextBusinessOpening(now, hours)).toBe(now);
  });
});
