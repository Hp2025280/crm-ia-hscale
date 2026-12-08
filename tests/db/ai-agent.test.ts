import { randomUUID } from "node:crypto";
import type { BetaMessage } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { AiClient, ConverseRequest, InboundClassification } from "@/lib/ai/client";
import {
  adminClient,
  assertLocalDatabase,
  createTenantFixture,
  must,
  randomPhone,
  type Db,
} from "./helpers";

// Inngest is not running in tests: capture events instead.
vi.mock("@/inngest/client", () => ({
  inngest: { send: vi.fn(async () => ({ ids: ["test"] })) },
}));

const { handleInboundSms } = await import("@/lib/sms/inbound");
const { processInbound } = await import("@/lib/ai/process-inbound");

type Fixture = Awaited<ReturnType<typeof createTenantFixture>>;

let db: Db;
let t: Fixture;

const NIGHT_NY = new Date("2026-12-05T03:30:00Z"); // Fri 22:30 New York — office closed
const MONDAY_10_NY = new Date("2026-12-07T15:00:00Z"); // business hours

// ---------------------------------------------------------------------------
// Scripted fake of the Anthropic client — no API calls in these tests.
// ---------------------------------------------------------------------------

type Step =
  | { tools: Array<{ name: string; input: Record<string, unknown> }> }
  | { text: string }
  | { refusal: true };

function message(step: Step): BetaMessage {
  const base = {
    id: `msg_${randomUUID()}`,
    type: "message",
    role: "assistant",
    model: "fake-sonnet",
    stop_sequence: null,
    usage: {
      input_tokens: 100,
      output_tokens: 20,
      cache_read_input_tokens: 80,
      cache_creation_input_tokens: 0,
    },
  };
  if ("tools" in step) {
    return {
      ...base,
      stop_reason: "tool_use",
      content: step.tools.map((tool) => ({
        type: "tool_use",
        id: `toolu_${randomUUID()}`,
        name: tool.name,
        input: tool.input,
      })),
    } as unknown as BetaMessage;
  }
  if ("refusal" in step) {
    return { ...base, stop_reason: "refusal", content: [] } as unknown as BetaMessage;
  }
  return {
    ...base,
    stop_reason: "end_turn",
    content: [{ type: "text", text: step.text }],
  } as unknown as BetaMessage;
}

function fakeAi(
  steps: Step[],
  classification: InboundClassification = { emergency: false, opt_out: false, language: "en" },
) {
  const requests: ConverseRequest[] = [];
  const queue = [...steps];
  const client: AiClient = {
    conversationModel: "fake-sonnet",
    classifierModel: "fake-haiku",
    converse: vi.fn(async (request: ConverseRequest) => {
      requests.push(structuredClone(request));
      const next = queue.shift();
      if (!next) throw new Error("fake AI: no more scripted responses");
      return message(next);
    }),
    classifyInbound: vi.fn(async () => ({
      result: classification,
      usage: { inputTokens: 10, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0 },
      stopReason: "end_turn",
    })),
    structureReport: vi.fn(async () => {
      throw new Error("fake AI: structureReport is not used in these tests");
    }),
  };
  return { client, requests };
}

const sid = () => `SM${randomUUID().replaceAll("-", "")}`;

/** A lead texts the business number; returns ids for processInbound. */
async function leadTexts(body: string, phone = randomPhone()) {
  const result = await handleInboundSms(db, {
    MessageSid: sid(),
    From: phone,
    To: t.businessNumber,
    Body: body,
  });
  if (result.outcome !== "recorded") throw new Error(`unexpected ${result.outcome}`);
  const conversation = must(
    await db
      .from("conversations")
      .select("id")
      .eq("tenant_id", t.tenantId)
      .eq("lead_id", result.leadId)
      .single(),
  );
  return { tenantId: t.tenantId, leadId: result.leadId, conversationId: conversation.id, phone };
}

async function outbound(leadId: string) {
  return must(
    await db
      .from("messages")
      .select("body, sender_type, status, template_key, blocked_reason")
      .eq("tenant_id", t.tenantId)
      .eq("lead_id", leadId)
      .eq("direction", "outbound")
      .order("created_at"),
  );
}

async function conversationState(conversationId: string) {
  return must(
    await db
      .from("conversations")
      .select("state")
      .eq("tenant_id", t.tenantId)
      .eq("id", conversationId)
      .single(),
  ).state;
}

beforeAll(async () => {
  assertLocalDatabase();
  process.env.SMS_PROVIDER = "simulator";
  db = adminClient();
  t = await createTenantFixture(db, "AiTenant");
});

beforeEach(async () => {
  // Reset per-test state that the fixture shares.
  must(await db.from("tenants").update({ ai_enabled: true }).eq("id", t.tenantId).select("id"));
});

describe("AI conversation (out of hours)", () => {
  it("qualifies, records a visit request, hands off and replies once", async () => {
    const ids = await leadTexts(
      "Hi, my AC stopped working. I'm Maria, 12 Main St, Boston MA 02101",
    );
    const { client, requests } = fakeAi([
      {
        tools: [
          {
            name: "update_lead_fields",
            input: {
              first_name: "Maria",
              last_name: null,
              email: null,
              address_line1: "12 Main St",
              city: "Boston",
              state: "ma",
              zip: "02101",
              service_type: "repair",
              property_type: null,
              urgency: null,
              answers: [{ question: "Is your system completely down?", answer: "yes" }],
            },
          },
          { name: "check_service_area", input: { zip: "02101" } },
        ],
      },
      {
        tools: [
          {
            name: "request_appointment",
            input: { preferred_date: null, preferred_period: "morning", notes: null },
          },
          {
            name: "handoff_to_human",
            input: { reason: "qualified", summary: "AC down, Boston 02101, prefers mornings." },
          },
        ],
      },
      { text: "Thanks Maria! Our team will reach out during business hours to confirm a time." },
    ]);

    const result = await processInbound(db, () => client, { ...ids, now: NIGHT_NY });
    expect(result).toMatchObject({
      outcome: "agent",
      agent: { outcome: "replied", sendStatus: "sent" },
    });

    // The model never receives or chooses a tenant id; the cached block comes first.
    expect(requests[0]?.system[0]?.cache_control).toEqual({ type: "ephemeral" });
    expect(JSON.stringify(requests[0]?.tools)).not.toContain("tenant");

    const lead = must(
      await db
        .from("leads")
        .select("first_name, state, zip, service_type, stage, qualification")
        .eq("id", ids.leadId)
        .single(),
    );
    expect(lead).toMatchObject({
      first_name: "Maria",
      state: "MA",
      zip: "02101",
      service_type: "repair",
      stage: "appointment_requested",
    });
    expect(lead.qualification).toMatchObject({
      answers: { "Is your system completely down?": "yes" },
    });

    const request = must(
      await db
        .from("appointment_requests")
        .select("status, preferred_period, created_by")
        .eq("lead_id", ids.leadId)
        .single(),
    );
    expect(request).toEqual({ status: "requested", preferred_period: "morning", created_by: "ai" });

    const handoff = must(
      await db.from("handoffs").select("reason, requested_by").eq("lead_id", ids.leadId).single(),
    );
    expect(handoff).toEqual({ reason: "qualified", requested_by: "ai" });
    const task = must(
      await db.from("call_tasks").select("kind, status, due_at").eq("lead_id", ids.leadId).single(),
    );
    expect(task).toMatchObject({ kind: "callback", status: "pending" });
    expect(new Date(task.due_at).toISOString()).toBe("2026-12-07T13:00:00.000Z"); // Monday 08:00 NY

    expect(await outbound(ids.leadId)).toEqual([
      expect.objectContaining({
        sender_type: "ai",
        status: "sent",
        body: expect.stringContaining("Thanks Maria"),
      }),
    ]);
    expect(await conversationState(ids.conversationId)).toBe("human_control");

    const runs = must(
      await db
        .from("ai_runs")
        .select("purpose, status, tool_calls, input_tokens")
        .eq("lead_id", ids.leadId)
        .order("created_at"),
    );
    expect(runs.map((r) => r.purpose)).toEqual(["classification", "conversation"]);
    expect(runs[1]).toMatchObject({ status: "ok", input_tokens: 300 });
    expect((runs[1]?.tool_calls as unknown[]).length).toBe(4);

    // Same message again (retried job): nothing new is sent.
    const again = await processInbound(db, () => client, { ...ids, now: NIGHT_NY });
    expect(again).toMatchObject({ outcome: "skipped" });
    expect(await outbound(ids.leadId)).toHaveLength(1);
  });

  it("returns validation errors to the model instead of saving bad data", async () => {
    const ids = await leadTexts("need maintenance, zip is abc");
    const { client, requests } = fakeAi([
      { tools: [{ name: "check_service_area", input: { zip: "abc" } }] },
      {
        tools: [
          {
            name: "request_appointment",
            input: { preferred_date: "2020-01-01", preferred_period: "any", notes: null },
          },
        ],
      },
      { text: "Could you send me your 5-digit ZIP code?" },
    ]);
    await processInbound(db, () => client, { ...ids, now: NIGHT_NY });

    const toolResults = requests[1]?.messages.at(-1)?.content as Array<{
      is_error: boolean;
      content: string;
    }>;
    expect(toolResults[0]).toMatchObject({
      is_error: true,
      content: expect.stringContaining("invalid_input"),
    });
    const second = requests[2]?.messages.at(-1)?.content as Array<{
      is_error: boolean;
      content: string;
    }>;
    expect(second[0]).toMatchObject({
      is_error: true,
      content: expect.stringContaining("missing_zip"),
    });
    expect(
      must(await db.from("appointment_requests").select("id").eq("lead_id", ids.leadId)),
    ).toHaveLength(0);
    expect(await conversationState(ids.conversationId)).toBe("ai_active");
  });

  it("refuses an appointment request outside the service area", async () => {
    const ids = await leadTexts("AC broken, I'm at 90210");
    const { client, requests } = fakeAi([
      {
        tools: [
          {
            name: "update_lead_fields",
            input: {
              first_name: null,
              last_name: null,
              email: null,
              address_line1: null,
              city: null,
              state: null,
              zip: "90210",
              service_type: "repair",
              property_type: null,
              urgency: null,
              answers: null,
            },
          },
          {
            name: "request_appointment",
            input: { preferred_date: null, preferred_period: "any", notes: null },
          },
        ],
      },
      { text: "Thanks! Our team will review your request and get back to you." },
    ]);
    await processInbound(db, () => client, { ...ids, now: NIGHT_NY });
    const results = requests[1]?.messages.at(-1)?.content as Array<{
      is_error: boolean;
      content: string;
    }>;
    expect(results[1]).toMatchObject({
      is_error: true,
      content: expect.stringContaining("service_area_not_confirmed"),
    });
  });

  it("holds back a reply that mentions a price and hands the lead to a human", async () => {
    const ids = await leadTexts("how much is a visit?");
    const { client } = fakeAi([{ text: "A diagnostic visit is $89." }]);
    const result = await processInbound(db, () => client, { ...ids, now: NIGHT_NY });

    expect(result).toMatchObject({
      agent: { outcome: "blocked_by_guard", violations: ["mentions_price"] },
    });
    expect(await outbound(ids.leadId)).toHaveLength(0);
    expect(await conversationState(ids.conversationId)).toBe("human_control");
    const handoff = must(
      await db.from("handoffs").select("reason").eq("lead_id", ids.leadId).single(),
    );
    expect(handoff.reason).toBe("ai_uncertain");
  });

  it("hands off when the model refuses or fails", async () => {
    const refused = await leadTexts("hello");
    const { client } = fakeAi([{ refusal: true }]);
    expect(await processInbound(db, () => client, { ...refused, now: NIGHT_NY })).toMatchObject({
      agent: { outcome: "no_reply" },
    });
    expect(await conversationState(refused.conversationId)).toBe("human_control");

    const failing = await leadTexts("hello again");
    const broken = fakeAi([]); // throws on the first call
    expect(
      await processInbound(db, () => broken.client, { ...failing, now: NIGHT_NY }),
    ).toMatchObject({
      agent: { outcome: "error" },
    });
    expect(await conversationState(failing.conversationId)).toBe("human_control");
    const errors = must(
      await db
        .from("integration_errors")
        .select("provider, operation")
        .eq("lead_id", failing.leadId),
    );
    expect(errors).toEqual([{ provider: "anthropic", operation: "conversation" }]);
  });

  it("mark_opt_out sends only the fixed confirmation", async () => {
    const ids = await leadTexts("nah I'm good, no more of these");
    const { client } = fakeAi([{ tools: [{ name: "mark_opt_out", input: {} }] }]);
    expect(await processInbound(db, () => client, { ...ids, now: NIGHT_NY })).toMatchObject({
      agent: { outcome: "opted_out" },
    });
    expect(await outbound(ids.leadId)).toEqual([
      expect.objectContaining({ template_key: "opt_out_confirmation", status: "sent" }),
    ]);
    expect(await conversationState(ids.conversationId)).toBe("opted_out");
  });
});

describe("when the AI does not answer", () => {
  it("stays silent in business hours (the attendant answers)", async () => {
    const ids = await leadTexts("Is anyone there?");
    const { client } = fakeAi([]);
    expect(await processInbound(db, () => client, { ...ids, now: MONDAY_10_NY })).toEqual({
      outcome: "skipped",
      reason: "business_hours",
    });
    expect(client.converse).not.toHaveBeenCalled();
  });

  it("stays silent when the tenant switched the AI off", async () => {
    must(await db.from("tenants").update({ ai_enabled: false }).eq("id", t.tenantId).select("id"));
    const ids = await leadTexts("hello?");
    const { client } = fakeAi([]);
    expect(await processInbound(db, () => client, { ...ids, now: NIGHT_NY })).toEqual({
      outcome: "skipped",
      reason: "ai_disabled",
    });
  });

  it("records an integration error when the API key is missing", async () => {
    const ids = await leadTexts("hello there");
    const result = await processInbound(
      db,
      () => {
        throw new Error("ANTHROPIC_API_KEY is not set");
      },
      { ...ids, now: NIGHT_NY },
    );
    expect(result).toEqual({ outcome: "skipped", reason: "ai_not_configured" });
    const errors = must(
      await db.from("integration_errors").select("operation").eq("lead_id", ids.leadId),
    );
    expect(errors).toEqual([{ operation: "client_setup" }]);
  });
});

describe("emergencies", () => {
  it("keyword: fixed text, alert, human control — before any model call", async () => {
    const ids = await leadTexts("I smell gas in the basement");
    const { client } = fakeAi([]);
    const result = await processInbound(db, () => client, { ...ids, now: MONDAY_10_NY });

    expect(result).toEqual({ outcome: "emergency", matched: ["gas_smell"], textSent: true });
    expect(client.classifyInbound).not.toHaveBeenCalled();
    expect(client.converse).not.toHaveBeenCalled();
    expect(await outbound(ids.leadId)).toEqual([
      expect.objectContaining({ template_key: "emergency", sender_type: "system", status: "sent" }),
    ]);
    const alert = must(
      await db
        .from("staff_alerts")
        .select("kind")
        .eq("lead_id", ids.leadId)
        .eq("kind", "emergency"),
    );
    expect(alert).toHaveLength(1);
    const lead = must(await db.from("leads").select("urgency").eq("id", ids.leadId).single());
    expect(lead.urgency).toBe("emergency");
    expect(await conversationState(ids.conversationId)).toBe("human_control");
  });

  it("classifier catches what keywords miss", async () => {
    const ids = await leadTexts("my kid feels dizzy and the heater makes a weird hiss");
    const { client } = fakeAi([], { emergency: true, opt_out: false, language: "en" });
    const result = await processInbound(db, () => client, { ...ids, now: NIGHT_NY });
    expect(result).toMatchObject({ outcome: "emergency", matched: ["classifier"] });
    expect(client.converse).not.toHaveBeenCalled();
  });

  it("never improvises: no text when the emergency template is pending review", async () => {
    const settings = must(
      await db.from("tenant_settings").select("templates").eq("tenant_id", t.tenantId).single(),
    );
    const templates = settings.templates as Record<string, string>;
    must(
      await db
        .from("tenant_settings")
        .update({ templates: { ...templates, emergency: "PENDING REVIEW - draft" } })
        .eq("tenant_id", t.tenantId)
        .select("tenant_id"),
    );
    try {
      const ids = await leadTexts("there is smoke coming from the furnace");
      const { client } = fakeAi([]);
      const result = await processInbound(db, () => client, { ...ids, now: NIGHT_NY });
      expect(result).toMatchObject({ outcome: "emergency", textSent: false });
      expect(await outbound(ids.leadId)).toHaveLength(0);
      expect(
        must(
          await db
            .from("staff_alerts")
            .select("kind")
            .eq("lead_id", ids.leadId)
            .eq("kind", "emergency"),
        ),
      ).toHaveLength(1);
    } finally {
      must(
        await db
          .from("tenant_settings")
          .update({ templates })
          .eq("tenant_id", t.tenantId)
          .select("tenant_id"),
      );
    }
  });
});

describe("classifier opt-out", () => {
  it("records the opt-out and sends the fixed confirmation", async () => {
    const ids = await leadTexts("Remove my number from your list");
    const { client } = fakeAi([], { emergency: false, opt_out: true, language: "en" });
    expect(await processInbound(db, () => client, { ...ids, now: NIGHT_NY })).toEqual({
      outcome: "opted_out",
    });
    expect(await conversationState(ids.conversationId)).toBe("opted_out");
    expect(await outbound(ids.leadId)).toEqual([
      expect.objectContaining({ template_key: "opt_out_confirmation" }),
    ]);
  });
});
