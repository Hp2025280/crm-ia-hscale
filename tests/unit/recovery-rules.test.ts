import { describe, expect, it } from "vitest";
import {
  DEFAULT_RECOVERY_CADENCE,
  emptyQuote,
  financingPlans,
  monthlyPayment,
  nextFollowUpAt,
  nextStep,
  quoteOptionsSchema,
  recoveryCadence,
  recoveryPriority,
  reactivationEligible,
  LOSS_REASONS,
  stageAfterReport,
} from "@/lib/recovery/rules";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-07T15:00:00Z");

describe("stageAfterReport", () => {
  it("maps outcomes to stages", () => {
    expect(stageAfterReport("appointment_confirmed", "won")).toBe("won");
    expect(stageAfterReport("appointment_confirmed", "lost")).toBe("lost");
    expect(stageAfterReport("appointment_confirmed", "estimate")).toBe("estimate");
    expect(stageAfterReport("appointment_confirmed", "followup")).toBe("recovery");
  });
  it("'visited' only moves leads that were before the visit", () => {
    expect(stageAfterReport("appointment_confirmed", "visited")).toBe("visited");
    expect(stageAfterReport("estimate", "visited")).toBeNull();
    expect(stageAfterReport("recovery", "visited")).toBeNull();
  });
});

describe("financing", () => {
  it("amortizes like a standard loan", () => {
    // $10,000 over 60 months at 8.99% APR ≈ $207.54
    expect(Math.round(monthlyPayment(1_000_000, 8.99, 60))).toBe(20754);
    // 0% APR is a straight split
    expect(monthlyPayment(1_200_000, 0, 12)).toBe(100_000);
    expect(monthlyPayment(0, 8.99, 60)).toBe(0);
  });
  it("has no default plans: the simulator stays off until plans are approved (playbook p. 21)", () => {
    expect(financingPlans([])).toEqual([]);
    expect(financingPlans(null)).toEqual([]);
    expect(financingPlans([{ id: "x", name: "", apr: 5, months: 12 }])).toEqual([]);
    const custom = [{ id: "a", name: "36 mo", apr: 5.99, months: 36 }];
    expect(financingPlans(custom)).toEqual(custom);
  });
});

describe("recovery cadence", () => {
  it("uses the default cadence when the stored one is invalid", () => {
    expect(recoveryCadence(null)).toEqual(DEFAULT_RECOVERY_CADENCE);
    expect(recoveryCadence([])).toEqual(DEFAULT_RECOVERY_CADENCE);
    expect(
      recoveryCadence([
        { day: 5, ch: "sms" },
        { day: 0, ch: "call" },
      ]).map((s) => s.day),
    ).toEqual([0, 5]);
  });
  it("next step repeats the last step", () => {
    const c = DEFAULT_RECOVERY_CADENCE;
    // Playbook p. 24: day 0 proposal text, then calls on days 1, 3, 5, 7 and 14.
    expect(c.map((s) => s.day)).toEqual([0, 1, 3, 5, 7, 14]);
    expect(nextStep(c, 0)).toEqual({ day: 0, ch: "sms" });
    expect(nextStep(c, 2)).toEqual({ day: 3, ch: "call" });
    expect(nextStep(c, 99)).toEqual({ day: 14, ch: "call" });
  });
  it("schedules the gap to the next step, at least one day", () => {
    const c = DEFAULT_RECOVERY_CADENCE;
    expect(nextFollowUpAt(c, 1, NOW)?.getTime()).toBe(NOW + DAY); // day 0 → day 1
    expect(nextFollowUpAt(c, 2, NOW)?.getTime()).toBe(NOW + 2 * DAY); // day 1 → day 3
    expect(nextFollowUpAt(c, 4, NOW)?.getTime()).toBe(NOW + 2 * DAY); // day 5 → day 7
    expect(nextFollowUpAt(c, 5, NOW)?.getTime()).toBe(NOW + 7 * DAY); // day 7 → day 14
    expect(
      nextFollowUpAt(
        [
          { day: 0, ch: "call" },
          { day: 0, ch: "sms" },
        ],
        1,
        NOW,
      )?.getTime(),
    ).toBe(NOW + DAY);
    expect(nextFollowUpAt(c, c.length, NOW)).toBeNull();
  });
  it("prioritizes value, overdue days and urgency", () => {
    const base = { deal_value_cents: 1_000_000, next_action_at: null, urgency: "low" };
    const overdue = { ...base, next_action_at: new Date(NOW - 3 * DAY).toISOString() };
    const urgent = { ...base, urgency: "urgent" };
    expect(recoveryPriority(base, NOW)).toBe(10);
    expect(recoveryPriority(overdue, NOW)).toBe(16);
    expect(recoveryPriority(urgent, NOW)).toBe(18);
  });
});

describe("4-option quote", () => {
  it("starts with the Plenum option names", () => {
    expect(emptyQuote("en").map((o) => o.name)).toEqual([
      "Essential",
      "Comfort",
      "Advanced",
      "Elite",
    ]);
    // Playbook option names are kept in English in both languages.
    expect(emptyQuote("pt").map((o) => o.name)).toEqual(emptyQuote("en").map((o) => o.name));
  });
  it("needs exactly 4 options and at most one chosen", () => {
    const q = emptyQuote("en");
    expect(quoteOptionsSchema.safeParse(q).success).toBe(true);
    expect(quoteOptionsSchema.safeParse(q.slice(0, 3)).success).toBe(false);
    const two = q.map((o, i) => ({ ...o, chosen: i < 2 }));
    expect(quoteOptionsSchema.safeParse(two).success).toBe(false);
    const neg = q.map((o) => ({ ...o, price_cents: -1 }));
    expect(quoteOptionsSchema.safeParse(neg).success).toBe(false);
  });
});

describe("playbook alignment", () => {
  const old = new Date(NOW - 61 * DAY).toISOString();
  const recent = new Date(NOW - 10 * DAY).toISOString();

  it("reactivates dormant leads and 'not now' losses after 60 days only (p. 24)", () => {
    expect(
      reactivationEligible({ stage: "dormant", lost_reason: null, updated_at: old }, NOW, false),
    ).toBe(true);
    expect(
      reactivationEligible({ stage: "lost", lost_reason: "timing", updated_at: old }, NOW, false),
    ).toBe(true);
    expect(
      reactivationEligible({ stage: "dormant", lost_reason: null, updated_at: recent }, NOW, false),
    ).toBe(false);
  });

  it("does not chase confirmed losses or opted-out leads (p. 23)", () => {
    expect(
      reactivationEligible(
        { stage: "lost", lost_reason: "competitor", updated_at: old },
        NOW,
        false,
      ),
    ).toBe(false);
    expect(
      reactivationEligible({ stage: "dormant", lost_reason: null, updated_at: old }, NOW, true),
    ).toBe(false);
  });

  it("uses the playbook loss reasons; 'no response' is Dormant, not a loss (p. 26)", () => {
    expect([...LOSS_REASONS]).toEqual([
      "price",
      "competitor",
      "timing",
      "scope",
      "withdrew",
      "notfit",
      "other",
    ]);
  });
});
