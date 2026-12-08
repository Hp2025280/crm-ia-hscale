import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import {
  TENANT_TABLES,
  adminClient,
  anonClient,
  assertLocalDatabase,
  createTenantFixture,
  createUser,
  must,
  randomPhone,
  type Db,
} from "./helpers";

type Fixture = Awaited<ReturnType<typeof createTenantFixture>>;

let admin: Db;
let a: Fixture;
let b: Fixture;
let agentA: { userId: string; client: Db };
let ownerB: { userId: string; client: Db };
let platformAdmin: { userId: string; client: Db };

beforeAll(async () => {
  assertLocalDatabase();
  admin = adminClient();
  a = await createTenantFixture(admin, "TenantA");
  b = await createTenantFixture(admin, "TenantB");

  agentA = await createUser(admin);
  ownerB = await createUser(admin);
  platformAdmin = await createUser(admin);

  must(
    await admin
      .from("memberships")
      .insert([
        { tenant_id: a.tenantId, user_id: agentA.userId, role: "office" },
        { tenant_id: b.tenantId, user_id: ownerB.userId, role: "owner" },
      ])
      .select(),
  );
  must(await admin.from("platform_admins").insert({ user_id: platformAdmin.userId }).select());
});

describe("tenant isolation (RLS)", () => {
  it("anonymous visitors cannot read any table", async () => {
    const anon = anonClient();
    for (const table of [...TENANT_TABLES, "tenants", "unrouted_messages"] as const) {
      const { data } = await anon.from(table).select("*").limit(1);
      expect(data ?? [], table).toEqual([]);
    }
  });

  it("a member reads only rows of their own tenant, in every table", async () => {
    for (const table of TENANT_TABLES) {
      const rows = must(await agentA.client.from(table).select("tenant_id"));
      expect(rows.length, `${table} should have tenant A rows`).toBeGreaterThan(0);
      expect(
        rows.every((r) => r.tenant_id === a.tenantId),
        `${table} leaked another tenant`,
      ).toBe(true);
    }
    const tenants = must(await agentA.client.from("tenants").select("id"));
    expect(tenants.map((t) => t.id)).toEqual([a.tenantId]);
  });

  it("a member cannot read another tenant's lead by id", async () => {
    const rows = must(await agentA.client.from("leads").select("id").eq("id", b.lead.id));
    expect(rows).toEqual([]);
  });

  it("a member cannot update another tenant's rows", async () => {
    const lead = must(
      await agentA.client
        .from("leads")
        .update({ first_name: "hacked" })
        .eq("id", b.lead.id)
        .select(),
    );
    expect(lead).toEqual([]);

    const conv = must(
      await agentA.client
        .from("conversations")
        .update({ state: "human_control" })
        .eq("id", b.conversation.id)
        .select(),
    );
    expect(conv).toEqual([]);

    const fresh = must(await admin.from("leads").select("first_name").eq("id", b.lead.id).single());
    expect(fresh.first_name).toBe("TenantB");
  });

  it("a member cannot insert rows into another tenant", async () => {
    const { error } = await agentA.client
      .from("leads")
      .insert({ tenant_id: b.tenantId, phone: randomPhone() });
    expect(error).not.toBeNull();
  });

  it("tenant_id cannot be changed on an existing row", async () => {
    const { error } = await admin
      .from("leads")
      .update({ tenant_id: b.tenantId })
      .eq("id", a.lead.id);
    expect(error?.message).toMatch(/tenant_id cannot be changed/);
  });

  it("rows cannot reference a parent from another tenant", async () => {
    const { error } = await admin.from("messages").insert({
      tenant_id: b.tenantId,
      conversation_id: a.conversation.id,
      lead_id: a.lead.id,
      direction: "inbound",
      sender_type: "lead",
      body: "cross-tenant",
      from_e164: a.leadPhone,
      to_e164: b.businessNumber,
      twilio_sid: `SM${randomUUID().replaceAll("-", "")}`,
      status: "received",
    });
    expect(error?.code).toBe("23503"); // foreign_key_violation
  });

  it("the panel cannot write messages, consents or opt-outs (server only)", async () => {
    const message = await agentA.client.from("messages").insert({
      tenant_id: a.tenantId,
      conversation_id: a.conversation.id,
      lead_id: a.lead.id,
      direction: "outbound",
      sender_type: "human",
      body: "bypassing the send gate",
      from_e164: a.businessNumber,
      to_e164: a.leadPhone,
      dedup_key: randomUUID(),
      status: "queued",
    });
    expect(message.error).not.toBeNull();

    const optOut = await agentA.client
      .from("opt_outs")
      .insert({ tenant_id: a.tenantId, phone: randomPhone(), source: "manual" });
    expect(optOut.error).not.toBeNull();
  });

  it("only owners/managers can switch the AI off", async () => {
    const byAgent = must(
      await agentA.client
        .from("tenants")
        .update({ ai_enabled: false })
        .eq("id", a.tenantId)
        .select(),
    );
    expect(byAgent).toEqual([]);

    const byOwner = must(
      await ownerB.client
        .from("tenants")
        .update({ ai_enabled: false })
        .eq("id", b.tenantId)
        .select("ai_enabled"),
    );
    expect(byOwner).toEqual([{ ai_enabled: false }]);

    const renamed = await ownerB.client.from("tenants").update({ name: "x" }).eq("id", b.tenantId);
    expect(renamed.error).not.toBeNull(); // only ai_enabled is writable
  });

  it("platform admins see every tenant; members do not see unrouted messages", async () => {
    must(
      await admin
        .from("unrouted_messages")
        .insert({
          from_e164: randomPhone(),
          to_e164: randomPhone(),
          body: "hello?",
          twilio_sid: `SM${randomUUID().replaceAll("-", "")}`,
        })
        .select(),
    );

    const ids = must(await platformAdmin.client.from("tenants").select("id")).map((t) => t.id);
    expect(ids).toEqual(expect.arrayContaining([a.tenantId, b.tenantId]));

    const asAdmin = must(await platformAdmin.client.from("unrouted_messages").select("id"));
    expect(asAdmin.length).toBeGreaterThan(0);

    const asMember = must(await agentA.client.from("unrouted_messages").select("id"));
    expect(asMember).toEqual([]);
  });
});

describe("business rules enforced by the database", () => {
  it("a lead is unique per (tenant, phone) but the same phone may exist in another tenant", async () => {
    const dup = await admin.from("leads").insert({ tenant_id: a.tenantId, phone: a.leadPhone });
    expect(dup.error?.code).toBe("23505");

    const other = await admin.from("leads").insert({ tenant_id: b.tenantId, phone: a.leadPhone });
    expect(other.error).toBeNull();
  });

  it("an inbound MessageSid is stored only once", async () => {
    const sid = `SM${randomUUID().replaceAll("-", "")}`;
    const base = {
      tenant_id: a.tenantId,
      conversation_id: a.conversation.id,
      lead_id: a.lead.id,
      direction: "inbound",
      sender_type: "lead",
      body: "retry",
      from_e164: a.leadPhone,
      to_e164: a.businessNumber,
      twilio_sid: sid,
      status: "received",
    } as const;
    expect((await admin.from("messages").insert(base)).error).toBeNull();
    expect((await admin.from("messages").insert(base)).error?.code).toBe("23505");
  });

  it("outbound messages need a dedup key, and a key is used only once", async () => {
    const base = {
      tenant_id: a.tenantId,
      conversation_id: a.conversation.id,
      lead_id: a.lead.id,
      direction: "outbound",
      sender_type: "system",
      body: "Hi",
      from_e164: a.businessNumber,
      to_e164: a.leadPhone,
      status: "queued",
    } as const;
    expect((await admin.from("messages").insert(base)).error?.code).toBe("23514");

    const key = `welcome:${randomUUID()}`;
    expect((await admin.from("messages").insert({ ...base, dedup_key: key })).error).toBeNull();
    expect((await admin.from("messages").insert({ ...base, dedup_key: key })).error?.code).toBe(
      "23505",
    );
  });

  it("a lead has at most one open appointment request", async () => {
    const second = await admin
      .from("appointment_requests")
      .insert({ tenant_id: a.tenantId, lead_id: a.lead.id, created_by: "ai" });
    expect(second.error?.code).toBe("23505");
  });

  it("the AI (server without a user session) cannot confirm an appointment", async () => {
    const start = new Date(Date.now() + 86_400_000);
    const end = new Date(start.getTime() + 7_200_000);
    const { error } = await admin
      .from("appointment_requests")
      .update({
        status: "confirmed",
        confirmed_start: start.toISOString(),
        confirmed_end: end.toISOString(),
        confirmed_by: agentA.userId,
      })
      .eq("id", a.appointment.id);
    expect(error?.message).toMatch(/only be confirmed by a logged-in staff member/);
  });

  it("a staff member confirms an appointment and is recorded as the confirmer", async () => {
    const start = new Date(Date.now() + 86_400_000);
    const end = new Date(start.getTime() + 7_200_000);
    const confirmed = must(
      await agentA.client
        .from("appointment_requests")
        .update({
          status: "confirmed",
          confirmed_start: start.toISOString(),
          confirmed_end: end.toISOString(),
        })
        .eq("id", a.appointment.id)
        .select("status, confirmed_by")
        .single(),
    );
    expect(confirmed).toEqual({ status: "confirmed", confirmed_by: agentA.userId });
  });

  it("there is no duplicated open call task of the same kind", async () => {
    const twin = await admin.from("call_tasks").insert({
      tenant_id: a.tenantId,
      lead_id: a.lead.id,
      kind: "first_call",
      due_at: new Date().toISOString(),
    });
    expect(twin.error?.code).toBe("23505");
  });

  it("the attendant records a call: click Call, then the outcome", async () => {
    const started = must(
      await agentA.client
        .from("call_tasks")
        .update({
          status: "in_progress",
          started_at: new Date().toISOString(),
          started_by: agentA.userId,
        })
        .eq("id", a.callTask.id)
        .select("status")
        .single(),
    );
    expect(started.status).toBe("in_progress");

    const incomplete = await agentA.client
      .from("call_tasks")
      .update({ status: "completed" })
      .eq("id", a.callTask.id);
    expect(incomplete.error?.code).toBe("23514"); // completed needs outcome + ended_at

    const done = must(
      await agentA.client
        .from("call_tasks")
        .update({ status: "completed", outcome: "no_answer", ended_at: new Date().toISOString() })
        .eq("id", a.callTask.id)
        .select("status, outcome")
        .single(),
    );
    expect(done).toEqual({ status: "completed", outcome: "no_answer" });
  });

  it("conversation state changes are logged automatically", async () => {
    must(
      await agentA.client
        .from("conversations")
        .update({ state: "human_control" })
        .eq("id", a.conversation.id)
        .select(),
    );
    const events = must(
      await admin
        .from("pipeline_events")
        .select("from_value, to_value, actor_type, actor_user_id")
        .eq("lead_id", a.lead.id)
        .eq("type", "conversation_state_changed"),
    );
    expect(events).toContainEqual({
      from_value: "ai_active",
      to_value: "human_control",
      actor_type: "human",
      actor_user_id: agentA.userId,
    });
  });

  it("audit tables are append-only", async () => {
    const event = await admin
      .from("pipeline_events")
      .update({ type: "tampered" })
      .eq("lead_id", a.lead.id);
    expect(event.error?.message).toMatch(/append-only/);

    const consent = await admin
      .from("consents")
      .update({ consent_text: "tampered" })
      .eq("lead_id", a.lead.id);
    expect(consent.error?.message).toMatch(/append-only/);
  });

  it("only one active opt-out per phone and tenant", async () => {
    const phone = randomPhone();
    const row = { tenant_id: a.tenantId, phone, source: "stop_keyword" } as const;
    expect((await admin.from("opt_outs").insert(row)).error).toBeNull();
    expect((await admin.from("opt_outs").insert(row)).error?.code).toBe("23505");
  });

  it("phone numbers must be E.164", async () => {
    const { error } = await admin
      .from("leads")
      .insert({ tenant_id: a.tenantId, phone: "617-555-0100" });
    expect(error?.code).toBe("23514");
  });
});
