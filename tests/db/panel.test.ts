import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import {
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
let agentB: { userId: string; client: Db };

beforeAll(async () => {
  assertLocalDatabase();
  admin = adminClient();
  a = await createTenantFixture(admin, "PanelA");
  b = await createTenantFixture(admin, "PanelB");
  agentA = await createUser(admin);
  agentB = await createUser(admin);
  must(
    await admin
      .from("memberships")
      .insert([
        { tenant_id: a.tenantId, user_id: agentA.userId, role: "agent" },
        { tenant_id: b.tenantId, user_id: agentB.userId, role: "agent" },
      ])
      .select(),
  );
});

async function newLead(tenantId: string): Promise<string> {
  return must(
    await admin
      .from("leads")
      .insert({ tenant_id: tenantId, phone: randomPhone() })
      .select("id")
      .single(),
  ).id;
}

describe("panel (phase 4a)", () => {
  it("public sign-up is disabled: staff join only by invite", async () => {
    const { error } = await anonClient().auth.signUp({
      email: `signup-${randomUUID()}@example.test`,
      password: randomUUID(),
    });
    expect(error).not.toBeNull();
  });

  it("a member edits notes on their own company's lead, never on another company's", async () => {
    const leadA = await newLead(a.tenantId);
    const leadB = await newLead(b.tenantId);

    must(
      await agentA.client
        .from("leads")
        .update({ notes: "Prefers mornings" })
        .eq("tenant_id", a.tenantId)
        .eq("id", leadA)
        .select("id"),
    );
    const saved = must(await admin.from("leads").select("notes").eq("id", leadA).single());
    expect(saved.notes).toBe("Prefers mornings");

    const cross = await agentA.client
      .from("leads")
      .update({ notes: "x" })
      .eq("id", leadB)
      .select("id");
    expect(cross.data ?? []).toEqual([]);
    const untouched = must(await admin.from("leads").select("notes").eq("id", leadB).single());
    expect(untouched.notes).toBe("");
  });

  it("staff events are attributed to the signed-in user only", async () => {
    const leadA = await newLead(a.tenantId);
    must(
      await agentA.client
        .from("pipeline_events")
        .insert({
          tenant_id: a.tenantId,
          lead_id: leadA,
          type: "call_started",
          actor_type: "human",
          actor_user_id: agentA.userId,
        })
        .select("id"),
    );
    const forged = await agentA.client.from("pipeline_events").insert({
      tenant_id: a.tenantId,
      lead_id: leadA,
      type: "call_started",
      actor_type: "human",
      actor_user_id: agentB.userId,
    });
    expect(forged.error).not.toBeNull();
  });

  it("a member cannot change memberships (team changes go through owner-checked actions)", async () => {
    const own = must(
      await admin
        .from("memberships")
        .select("id")
        .eq("tenant_id", a.tenantId)
        .eq("user_id", agentA.userId)
        .single(),
    );
    const promoted = await agentA.client
      .from("memberships")
      .update({ role: "owner" })
      .eq("id", own.id)
      .select("id");
    expect(promoted.data ?? []).toEqual([]);
    const row = must(await admin.from("memberships").select("role").eq("id", own.id).single());
    expect(row.role).toBe("agent");
  });

  it("notes have a size limit", async () => {
    const leadA = await newLead(a.tenantId);
    const { error } = await admin
      .from("leads")
      .update({ notes: "x".repeat(10_001) })
      .eq("id", leadA);
    expect(error).not.toBeNull();
  });
});
