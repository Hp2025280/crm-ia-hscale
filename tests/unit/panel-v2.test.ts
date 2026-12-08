import { describe, expect, it } from "vitest";
import {
  buckets,
  computeMetrics,
  delta,
  formatDuration,
  type MetricLead,
} from "@/lib/panel/metrics";
import { PLAYBOOK } from "@/lib/playbook/content";
import {
  automationsSchema,
  cadenceSchema,
  isStepEnabled,
  unknownPlaceholders,
} from "@/lib/tenant/editable";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-07T15:00:00Z");
const iso = (ms: number) => new Date(ms).toISOString();

function lead(over: Partial<MetricLead> & { id: string }): MetricLead {
  return {
    created_at: iso(NOW - DAY),
    stage: "new",
    deal_value_cents: null,
    won_at: null,
    first_human_attempt_at: null,
    lost_reason: null,
    assigned_user_id: null,
    source_id: null,
    ...over,
  };
}

describe("editable tenant settings", () => {
  it("flags placeholders a template may not use", () => {
    expect(unknownPlaceholders("day0_followup", "Hi {first_name}")).toEqual([]);
    expect(unknownPlaceholders("day0_followup", "Hi {first_name}, {price} off")).toEqual(["price"]);
    expect(
      unknownPlaceholders("appointment_confirmed", "{date} {start}-{end} at {address}"),
    ).toEqual([]);
  });

  it("fills automation defaults from the playbook", () => {
    const a = automationsSchema.parse({});
    expect(a.new_lead_alert.on).toBe(true);
    expect(a.no_contact_alert).toEqual({ on: true, minutes: 15 });
    expect(a.stalled_alert.days).toBe(5);
    expect(
      automationsSchema.safeParse({ no_contact_alert: { on: true, minutes: 1 } }).success,
    ).toBe(false);
  });

  it("treats cadence steps as on unless switched off", () => {
    const c = cadenceSchema.parse({
      steps: [
        { key: "welcome_sms", channel: "sms", offset_minutes: 0, template_in_hours: "x" },
        { key: "first_call", channel: "call", offset_minutes: 0, enabled: false },
      ],
    });
    expect(isStepEnabled(c, "welcome_sms")).toBe(true);
    expect(isStepEnabled(c, "first_call")).toBe(false);
    expect(isStepEnabled(c, "missing")).toBe(true);
    // Unknown fields (templates, then_stage) survive a round trip.
    expect(c.steps[0]).toMatchObject({ template_in_hours: "x" });
    expect(cadenceSchema.parse({}).steps).toEqual([]);
  });
});

describe("dashboard metrics", () => {
  const leads = [
    lead({ id: "a", first_human_attempt_at: iso(NOW - DAY + 10 * 60_000) }),
    lead({ id: "b", stage: "appointment_requested" }),
    lead({
      id: "c",
      stage: "won",
      deal_value_cents: 650_000,
      won_at: iso(NOW - 3600_000),
      first_human_attempt_at: iso(NOW - DAY + 30 * 60_000),
    }),
    lead({ id: "d", stage: "lost", lost_reason: "Price" }),
    // Old lead won in the period: revenue counts by won date.
    lead({
      id: "e",
      created_at: iso(NOW - 60 * DAY),
      stage: "won",
      deal_value_cents: 100_000,
      won_at: iso(NOW - 2 * DAY),
    }),
  ];
  const reached = { estimate: new Set(["c"]), recovery: new Set(["e"]) };
  const visits = [{ lead_id: "c", status: "completed", confirmed_start: iso(NOW - 3 * DAY) }];

  it("computes the Plenum KPIs for a period", () => {
    const m = computeMetrics(leads, visits, reached, NOW - 30 * DAY, NOW + 1);
    expect(m.total).toBe(4);
    expect(m.contacted).toBe(4); // a by the call attempt; b, c and d left the "new" stage
    expect(m.booked).toBe(2); // b and c
    expect(m.won).toBe(2);
    expect(m.rev).toBe(750_000);
    expect(m.rec).toBe(100_000);
    expect(m.visits).toBe(1);
    expect(m.lost.map((l) => l.id)).toEqual(["d"]);
    expect(m.avgRespMs).toBe(20 * 60_000);
    expect(m.ticket).toBe(375_000);
  });

  it("shows change against the previous period", () => {
    expect(delta(10, 5)).toEqual({ cls: "up", text: "▲ 100%" });
    expect(delta(5, 10)).toEqual({ cls: "dn", text: "▼ 50%" });
    expect(delta(5, 10, true)).toEqual({ cls: "up", text: "▼ 50%" });
    expect(delta(3, 0)).toEqual({ cls: "up", text: "new" });
    expect(delta(0, 0)).toBeNull();
    expect(delta(1, null)).toBeNull();
  });

  it("buckets new leads and revenue", () => {
    const b = buckets(leads, NOW - 7 * DAY, NOW + 1, 7);
    expect(b.cnt.reduce((x, y) => x + y, 0)).toBe(4);
    expect(b.rev.reduce((x, y) => x + y, 0)).toBe(750_000);
  });

  it("formats durations", () => {
    expect(formatDuration(5 * 60_000)).toBe("5 min");
    expect(formatDuration(3 * 3600_000)).toBe("3.0 h");
    expect(formatDuration(3 * DAY)).toBe("3.0 d");
  });
});

describe("playbook content", () => {
  it("has both languages for every card", () => {
    const lists = [
      PLAYBOOK.company,
      PLAYBOOK.scripts,
      PLAYBOOK.follow,
      PLAYBOOK.close,
      PLAYBOOK.obj,
    ];
    for (const list of lists) {
      for (const card of list) {
        expect(card.t[0] && card.t[1] && card.b[0] && card.b[1]).toBeTruthy();
      }
    }
    expect(PLAYBOOK.train.length).toBeGreaterThan(0);
  });

  it("follows the High Flow playbook: no pressure closes, no made-up prices", () => {
    const text = JSON.stringify(PLAYBOOK);
    expect(text).not.toMatch(/move forward today/i);
    expect(text).not.toMatch(/\$\d/); // no example prices (they are not offers)
    expect(text).toContain("Essential · Comfort · Advanced · Elite");
  });
});
