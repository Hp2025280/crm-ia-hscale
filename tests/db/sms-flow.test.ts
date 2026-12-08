import { randomUUID } from "node:crypto";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  adminClient,
  assertLocalDatabase,
  createTenantFixture,
  must,
  randomPhone,
  type Db,
} from "./helpers";

// Inngest is not running in tests: capture the events instead.
const sent: { name: string; data: unknown }[] = [];
vi.mock("@/inngest/client", () => ({
  inngest: {
    send: vi.fn(async (event: { name: string; data: unknown }) => {
      sent.push(event);
      return { ids: ["test"] };
    }),
  },
}));

const { handleInboundSms } = await import("@/lib/sms/inbound");
const { sendSms, AUTOMATED_DAILY_LIMIT } = await import("@/lib/sms/send");
const { handleLeadForm, handleSiteLead, hashFormKey } = await import("@/lib/leads/form");
const { handleStatusCallback } = await import("@/lib/sms/status");

type Fixture = Awaited<ReturnType<typeof createTenantFixture>>;

let db: Db;
let t: Fixture;

const NOON_NY = new Date("2026-12-04T17:00:00Z");
const NIGHT_NY = new Date("2026-12-05T03:30:00Z"); // 22:30 New York

const sid = () => `SM${randomUUID().replaceAll("-", "")}`;

beforeAll(async () => {
  assertLocalDatabase();
  process.env.SMS_PROVIDER = "simulator";
  db = adminClient();
  t = await createTenantFixture(db, "SmsTenant");
});

beforeEach(() => {
  sent.length = 0;
});

/** A lead who agreed to texts on a form (pass consent: false for one who did not). */
async function newLead({ consent = true } = {}): Promise<{ leadId: string; phone: string }> {
  const phone = randomPhone();
  const lead = must(
    await db.from("leads").insert({ tenant_id: t.tenantId, phone }).select("id").single(),
  );
  if (consent) {
    must(
      await db
        .from("consents")
        .insert({
          tenant_id: t.tenantId,
          lead_id: lead.id,
          phone,
          channels: ["sms", "calls"],
          consent_text: "I agree to receive texts and calls.",
          consent_text_version: "test-v1",
          captured_at: new Date().toISOString(),
        })
        .select("id"),
    );
  }
  return { leadId: lead.id, phone };
}

describe("inbound SMS", () => {
  it("creates lead, conversation and message, and enqueues the event", async () => {
    const phone = randomPhone();
    const result = await handleInboundSms(db, {
      MessageSid: sid(),
      From: phone,
      To: t.businessNumber,
      Body: "My AC is broken",
    });
    expect(result).toMatchObject({ outcome: "recorded", tenantId: t.tenantId, keyword: null });
    expect(sent.map((e) => e.name)).toEqual(["sms/inbound.received"]);

    const lead = must(
      await db
        .from("leads")
        .select("id, last_inbound_at")
        .eq("tenant_id", t.tenantId)
        .eq("phone", phone)
        .single(),
    );
    expect(lead.last_inbound_at).not.toBeNull();
  });

  it("is idempotent per MessageSid (Twilio retries)", async () => {
    const payload = { MessageSid: sid(), From: randomPhone(), To: t.businessNumber, Body: "hi" };
    await handleInboundSms(db, payload);
    expect(await handleInboundSms(db, payload)).toEqual({ outcome: "duplicate" });

    const rows = must(await db.from("messages").select("id").eq("twilio_sid", payload.MessageSid));
    expect(rows).toHaveLength(1);
  });

  it("an unknown destination number goes to unrouted messages, without any reply", async () => {
    const payload = { MessageSid: sid(), From: randomPhone(), To: "+16175559999", Body: "hello" };
    expect(await handleInboundSms(db, payload)).toEqual({ outcome: "unrouted" });
    const rows = must(
      await db.from("unrouted_messages").select("id").eq("twilio_sid", payload.MessageSid),
    );
    expect(rows).toHaveLength(1);
    expect(sent).toEqual([]);
  });

  it("STOP opts out; automated texts are then blocked; START opts back in", async () => {
    const phone = randomPhone();
    const stop = await handleInboundSms(db, {
      MessageSid: sid(),
      From: phone,
      To: t.businessNumber,
      Body: "STOP",
    });
    expect(stop).toMatchObject({ keyword: "stop" });
    if (stop.outcome !== "recorded") throw new Error("expected recorded");
    expect(sent).toEqual([]); // keywords never reach the AI

    const blocked = await sendSms(db, {
      tenantId: t.tenantId,
      leadId: stop.leadId,
      purpose: "automated",
      body: "Day 3 check-in",
      dedupKey: randomUUID(),
      now: NOON_NY,
    });
    expect(blocked).toMatchObject({ status: "blocked", reason: "opted_out" });

    await handleInboundSms(db, {
      MessageSid: sid(),
      From: phone,
      To: t.businessNumber,
      Body: "START",
    });
    const after = await sendSms(db, {
      tenantId: t.tenantId,
      leadId: stop.leadId,
      purpose: "automated",
      body: "Day 3 check-in",
      dedupKey: randomUUID(),
      now: NOON_NY,
    });
    expect(after.status).toBe("sent");
  });

  it("a natural-language opt-out is recorded and confirmed once", async () => {
    const result = await handleInboundSms(db, {
      MessageSid: sid(),
      From: randomPhone(),
      To: t.businessNumber,
      Body: "please stop texting me",
    });
    expect(result).toMatchObject({ keyword: "natural_opt_out" });
    if (result.outcome !== "recorded") throw new Error("expected recorded");

    const outbound = must(
      await db
        .from("messages")
        .select("template_key, status")
        .eq("tenant_id", t.tenantId)
        .eq("lead_id", result.leadId)
        .eq("direction", "outbound"),
    );
    expect(outbound).toEqual([{ template_key: "opt_out_confirmation", status: "sent" }]);

    const conversation = must(
      await db
        .from("conversations")
        .select("state")
        .eq("tenant_id", t.tenantId)
        .eq("lead_id", result.leadId)
        .single(),
    );
    expect(conversation.state).toBe("opted_out");
  });
});

describe("send gate", () => {
  it("sends, and a repeated dedup key never sends twice", async () => {
    const { leadId } = await newLead();
    const input = {
      tenantId: t.tenantId,
      leadId,
      purpose: "automated" as const,
      body: "Welcome",
      dedupKey: `welcome:${leadId}`,
      now: NOON_NY,
    };
    expect((await sendSms(db, input)).status).toBe("sent");
    expect((await sendSms(db, input)).status).toBe("duplicate");
  });

  it("blocks automated texts outside 8am-9pm in the lead's timezone", async () => {
    const { leadId } = await newLead();
    const result = await sendSms(db, {
      tenantId: t.tenantId,
      leadId,
      purpose: "automated",
      body: "Late text",
      dedupKey: randomUUID(),
      now: NIGHT_NY,
    });
    expect(result).toMatchObject({ status: "blocked", reason: "quiet_hours" });

    const row = must(
      await db
        .from("messages")
        .select("status, blocked_reason")
        .eq("id", result.messageId)
        .single(),
    );
    expect(row).toEqual({ status: "blocked", blocked_reason: "quiet_hours" });
  });

  it("a staff reply is not blocked by quiet hours", async () => {
    const { leadId } = await newLead();
    const result = await sendSms(db, {
      tenantId: t.tenantId,
      leadId,
      purpose: "human",
      body: "Hi, Julia here",
      dedupKey: randomUUID(),
      now: NIGHT_NY,
    });
    expect(result.status).toBe("sent");
  });

  it(`allows at most ${AUTOMATED_DAILY_LIMIT} automated texts per lead in 24h`, async () => {
    const { leadId } = await newLead();
    const results = [];
    for (let i = 0; i <= AUTOMATED_DAILY_LIMIT; i++) {
      results.push(
        await sendSms(db, {
          tenantId: t.tenantId,
          leadId,
          purpose: "automated",
          body: `Text ${i}`,
          dedupKey: randomUUID(),
          now: NOON_NY,
        }),
      );
    }
    expect(results.slice(0, AUTOMATED_DAILY_LIMIT).every((r) => r.status === "sent")).toBe(true);
    expect(results.at(-1)).toMatchObject({ status: "blocked", reason: "rate_limit" });
  });

  it("human control blocks the AI and automation, but not the human", async () => {
    const { leadId } = await newLead();
    must(
      await db
        .from("conversations")
        .insert({ tenant_id: t.tenantId, lead_id: leadId, state: "human_control" })
        .select(),
    );
    const base = { tenantId: t.tenantId, leadId, body: "x", now: NOON_NY };
    expect(
      await sendSms(db, { ...base, purpose: "ai_reply", dedupKey: randomUUID() }),
    ).toMatchObject({
      reason: "human_control",
    });
    expect(
      await sendSms(db, { ...base, purpose: "automated", dedupKey: randomUUID() }),
    ).toMatchObject({
      reason: "human_control",
    });
    expect((await sendSms(db, { ...base, purpose: "human", dedupKey: randomUUID() })).status).toBe(
      "sent",
    );
  });

  it("the AI switch blocks AI replies only", async () => {
    const other = await createTenantFixture(db, "AiOff");
    must(await db.from("tenants").update({ ai_enabled: false }).eq("id", other.tenantId).select());
    const phone = randomPhone();
    const lead = must(
      await db.from("leads").insert({ tenant_id: other.tenantId, phone }).select("id").single(),
    );
    must(
      await db
        .from("consents")
        .insert({
          tenant_id: other.tenantId,
          lead_id: lead.id,
          phone,
          channels: ["sms", "calls"],
          consent_text: "I agree to receive texts and calls.",
          consent_text_version: "test-v1",
          captured_at: new Date().toISOString(),
        })
        .select("id"),
    );
    const base = { tenantId: other.tenantId, leadId: lead.id, body: "x", now: NOON_NY };
    expect(
      await sendSms(db, { ...base, purpose: "ai_reply", dedupKey: randomUUID() }),
    ).toMatchObject({
      reason: "ai_disabled",
    });
    expect(
      (await sendSms(db, { ...base, purpose: "automated", dedupKey: randomUUID() })).status,
    ).toBe("sent");
  });
});

describe("lead form", () => {
  const valid = {
    first_name: "Maria",
    phone: "",
    service_type: "repair",
    consent: true,
    consent_version: "test-v1",
    page_url: "https://example.com/hvac",
  };

  it("rejects an unknown form key", async () => {
    const result = await handleLeadForm(db, {
      key: "nope",
      payload: valid,
      ip: null,
      userAgent: null,
    });
    expect(result).toMatchObject({ ok: false, status: 404 });
  });

  it("requires the consent checkbox and a known consent version", async () => {
    const phone = randomPhone();
    const noConsent = await handleLeadForm(db, {
      key: t.formKey,
      payload: { ...valid, phone, consent: false },
      ip: null,
      userAgent: null,
    });
    expect(noConsent).toMatchObject({ ok: false, status: 400, fields: ["consent"] });

    const badVersion = await handleLeadForm(db, {
      key: t.formKey,
      payload: { ...valid, phone, consent_version: "v999" },
      ip: null,
      userAgent: null,
    });
    expect(badVersion).toMatchObject({ ok: false, status: 400, fields: ["consent_version"] });
  });

  it("creates the lead with consent proof (server text) and starts the flow once", async () => {
    const phone = randomPhone();
    const first = await handleLeadForm(db, {
      key: t.formKey,
      payload: { ...valid, phone, consent_text: "client tried to change the legal text" },
      ip: "203.0.113.7",
      userAgent: "test-agent",
    });
    expect(first).toMatchObject({ ok: true, created: true });
    if (!first.ok) throw new Error("expected ok");

    const consent = must(
      await db
        .from("consents")
        .select("consent_text, consent_text_version, channels, ip, user_agent, page_url")
        .eq("tenant_id", t.tenantId)
        .eq("lead_id", first.leadId)
        .single(),
    );
    expect(consent).toEqual({
      consent_text: "I agree to receive texts and calls (test).",
      consent_text_version: "test-v1",
      channels: ["sms", "calls"],
      ip: "203.0.113.7",
      user_agent: "test-agent",
      page_url: "https://example.com/hvac",
    });
    expect(sent.map((e) => e.name)).toEqual(["lead/created"]);

    const again = await handleLeadForm(db, {
      key: t.formKey,
      payload: { ...valid, phone },
      ip: null,
      userAgent: null,
    });
    expect(again).toMatchObject({ ok: true, created: false });
    expect(sent).toHaveLength(1); // no second welcome flow
  });
});

describe("SMS consent gate", () => {
  const automated = (leadId: string) => ({
    tenantId: t.tenantId,
    leadId,
    purpose: "automated" as const,
    body: "Welcome",
    dedupKey: randomUUID(),
    now: NOON_NY,
  });

  it("blocks automated texts to a lead without consent, but not the team's own texts", async () => {
    const { leadId } = await newLead({ consent: false });
    expect(await sendSms(db, automated(leadId))).toMatchObject({
      status: "blocked",
      reason: "no_consent",
    });
    expect((await sendSms(db, { ...automated(leadId), purpose: "human" })).status).toBe("sent");
  });

  it("allows automated texts once the lead has texted us", async () => {
    const { leadId, phone } = await newLead({ consent: false });
    await handleInboundSms(db, {
      MessageSid: sid(),
      From: phone,
      To: t.businessNumber,
      Body: "Hi, is anyone there?",
    });
    expect((await sendSms(db, automated(leadId))).status).toBe("sent");
  });
});

describe("site lead (server to server)", () => {
  const secret = `site-secret-${randomUUID()}`;
  const payload = {
    first_name: "Ana",
    last_name: "Souza",
    phone: "",
    email: "ana@example.com",
    zip: "02655",
    service_type: "repair",
    message: "Service: Heating or AC repair",
    page_url: "https://example.com/contact-us/",
    client_ip: "203.0.113.9",
    client_user_agent: "visitor-agent",
    gclid: "test-gclid-123",
    utm_campaign: "spring",
  };

  beforeAll(async () => {
    must(
      await db
        .from("lead_sources")
        .update({ server_key_hash: hashFormKey(secret) })
        .eq("tenant_id", t.tenantId)
        .eq("slug", "form")
        .select("id"),
    );
  });

  it("refuses a missing or unknown key", async () => {
    expect(await handleSiteLead(db, { secret: "", payload })).toMatchObject({ status: 401 });
    expect(await handleSiteLead(db, { secret: "wrong", payload })).toMatchObject({ status: 401 });
    // The public form key is not a server key.
    expect(await handleSiteLead(db, { secret: t.formKey, payload })).toMatchObject({ status: 401 });
  });

  it("creates the lead without consent, keeps the attribution and starts the flow", async () => {
    const phone = randomPhone();
    const result = await handleSiteLead(db, { secret, payload: { ...payload, phone } });
    expect(result).toMatchObject({ ok: true, created: true });
    if (!result.ok) throw new Error("expected ok");

    const lead = must(
      await db
        .from("leads")
        .select("first_name, last_name, email, zip, service_type, qualification")
        .eq("tenant_id", t.tenantId)
        .eq("id", result.leadId)
        .single(),
    );
    expect(lead).toMatchObject({
      first_name: "Ana",
      last_name: "Souza",
      email: "ana@example.com",
      zip: "02655",
      service_type: "repair",
      qualification: { form_message: "Service: Heating or AC repair" },
    });
    const consents = await db
      .from("consents")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", t.tenantId)
      .eq("lead_id", result.leadId);
    expect(consents.count).toBe(0);
    const attribution = must(
      await db
        .from("lead_attributions")
        .select("gclid, utm_campaign")
        .eq("tenant_id", t.tenantId)
        .eq("lead_id", result.leadId)
        .single(),
    );
    expect(attribution).toEqual({ gclid: "test-gclid-123", utm_campaign: "spring" });
    expect(sent.map((e) => e.name)).toEqual(["lead/created"]);

    expect(await sendSms(db, automated(result.leadId))).toMatchObject({ reason: "no_consent" });
  });

  it("records consent with the visitor's IP when the site form collected it", async () => {
    const phone = randomPhone();
    const result = await handleSiteLead(db, {
      secret,
      payload: { ...payload, phone, consent: "on", consent_version: "test-v1" },
    });
    if (!result.ok) throw new Error("expected ok");
    const consent = must(
      await db
        .from("consents")
        .select("consent_text_version, ip, user_agent")
        .eq("tenant_id", t.tenantId)
        .eq("lead_id", result.leadId)
        .single(),
    );
    expect(consent).toEqual({
      consent_text_version: "test-v1",
      ip: "203.0.113.9",
      user_agent: "visitor-agent",
    });
  });

  it("rejects invalid data without creating anything", async () => {
    const result = await handleSiteLead(db, { secret, payload: { ...payload, phone: "12" } });
    expect(result).toMatchObject({ ok: false, status: 400 });
  });

  function automated(leadId: string) {
    return {
      tenantId: t.tenantId,
      leadId,
      purpose: "automated" as const,
      body: "Welcome",
      dedupKey: randomUUID(),
      now: NOON_NY,
    };
  }
});

describe("delivery status callbacks", () => {
  it("updates status, ignores out-of-order callbacks and records failures", async () => {
    const { leadId } = await newLead();
    const result = await sendSms(db, {
      tenantId: t.tenantId,
      leadId,
      purpose: "human",
      body: "x",
      dedupKey: randomUUID(),
      now: NOON_NY,
    });
    if (result.status !== "sent") throw new Error("expected sent");

    await handleStatusCallback(db, { MessageSid: result.providerSid, MessageStatus: "delivered" });
    expect(
      await handleStatusCallback(db, { MessageSid: result.providerSid, MessageStatus: "sent" }),
    ).toBe("ignored");
    const row = must(
      await db.from("messages").select("status, delivered_at").eq("id", result.messageId).single(),
    );
    expect(row.status).toBe("delivered");
    expect(row.delivered_at).not.toBeNull();

    const second = await sendSms(db, {
      tenantId: t.tenantId,
      leadId,
      purpose: "human",
      body: "y",
      dedupKey: randomUUID(),
      now: NOON_NY,
    });
    if (second.status !== "sent") throw new Error("expected sent");
    await handleStatusCallback(db, {
      MessageSid: second.providerSid,
      MessageStatus: "undelivered",
      ErrorCode: "30007",
    });
    const errors = must(
      await db
        .from("integration_errors")
        .select("operation, error_code")
        .eq("tenant_id", t.tenantId)
        .eq("lead_id", leadId),
    );
    expect(errors).toEqual([{ operation: "sms_delivery", error_code: "30007" }]);
  });
});
