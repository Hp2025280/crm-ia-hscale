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
        { tenant_id: a.tenantId, user_id: agentA.userId, role: "office" },
        { tenant_id: b.tenantId, user_id: agentB.userId, role: "office" },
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
    expect(row.role).toBe("office");
  });

  it("members read company settings but cannot write them (settings go through manager-checked actions)", async () => {
    const read = must(
      await agentA.client
        .from("tenant_settings")
        .select("automations, cadence")
        .eq("tenant_id", a.tenantId)
        .single(),
    );
    expect(read.automations).toEqual({});

    const changed = await agentA.client
      .from("tenant_settings")
      .update({ automations: { new_lead_alert: { on: false } }, service_zips: ["01701"] })
      .eq("tenant_id", a.tenantId)
      .select("tenant_id");
    expect(changed.data ?? []).toEqual([]);
    const row = must(
      await admin
        .from("tenant_settings")
        .select("automations, service_zips")
        .eq("tenant_id", a.tenantId)
        .single(),
    );
    expect(row.automations).toEqual({});
    expect(row.service_zips).not.toContain("01701");

    const other = await agentA.client
      .from("tenant_settings")
      .select("tenant_id")
      .eq("tenant_id", b.tenantId);
    expect(other.data ?? []).toEqual([]);
  });

  it("automations must be a JSON object", async () => {
    const { error } = await admin
      .from("tenant_settings")
      .update({ automations: [] })
      .eq("tenant_id", a.tenantId);
    expect(error).not.toBeNull();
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

describe("visit reports, quotes and financing (Plenum V3)", () => {
  it("a member writes a visit report only as themselves and only in their own company", async () => {
    const leadA = await newLead(a.tenantId);
    const leadB = await newLead(b.tenantId);

    const own = await agentA.client
      .from("visit_reports")
      .insert({
        tenant_id: a.tenantId,
        lead_id: leadA,
        author_user_id: agentA.userId,
        outcome: "visited",
      })
      .select("id")
      .single();
    expect(own.error).toBeNull();

    const impersonated = await agentA.client.from("visit_reports").insert({
      tenant_id: a.tenantId,
      lead_id: leadA,
      author_user_id: agentB.userId,
      outcome: "visited",
    });
    expect(impersonated.error).not.toBeNull();

    const crossTenant = await agentA.client.from("visit_reports").insert({
      tenant_id: b.tenantId,
      lead_id: leadB,
      author_user_id: agentA.userId,
      outcome: "visited",
    });
    expect(crossTenant.error).not.toBeNull();

    const fromB = await agentB.client.from("visit_reports").select("id").eq("id", own.data!.id);
    expect(fromB.data).toEqual([]);

    // Reports are not edited from the browser.
    const upd = await agentA.client
      .from("visit_reports")
      .update({ diagnosis: "changed" })
      .eq("id", own.data!.id)
      .select("id");
    expect(upd.data ?? []).toEqual([]);
  });

  it("a visit that did not close needs the reason", async () => {
    const leadA = await newLead(a.tenantId);
    const base = { tenant_id: a.tenantId, lead_id: leadA, author_user_id: agentA.userId };
    for (const outcome of ["followup", "lost"] as const) {
      const { error } = await admin.from("visit_reports").insert({ ...base, outcome });
      expect(error).not.toBeNull();
    }
    const ok = await admin
      .from("visit_reports")
      .insert({ ...base, outcome: "lost", lost_reason: "price" });
    expect(ok.error).toBeNull();
    const badReason = await admin
      .from("visit_reports")
      .insert({ ...base, outcome: "lost", lost_reason: "whatever" });
    expect(badReason.error).not.toBeNull();
  });

  it("members cannot write photos or quotes directly (owner/server actions only)", async () => {
    const leadA = await newLead(a.tenantId);
    const report = must(
      await admin
        .from("visit_reports")
        .insert({
          tenant_id: a.tenantId,
          lead_id: leadA,
          author_user_id: agentA.userId,
          outcome: "visited",
        })
        .select("id")
        .single(),
    );

    const photo = await agentA.client.from("report_photos").insert({
      tenant_id: a.tenantId,
      report_id: report.id,
      storage_path: `${a.tenantId}/${report.id}/${randomUUID()}.jpg`,
      category: "before",
      content_type: "image/jpeg",
      size_bytes: 1000,
    });
    expect(photo.error).not.toBeNull();

    const quote = await agentA.client
      .from("lead_quotes")
      .insert({ tenant_id: a.tenantId, lead_id: leadA, options: [] });
    expect(quote.error).not.toBeNull();
  });

  it("photo paths must live under the company's own folder", async () => {
    const leadA = await newLead(a.tenantId);
    const report = must(
      await admin
        .from("visit_reports")
        .insert({ tenant_id: a.tenantId, lead_id: leadA, outcome: "visited" })
        .select("id")
        .single(),
    );
    const row = {
      tenant_id: a.tenantId,
      report_id: report.id,
      category: "before",
      content_type: "image/jpeg",
      size_bytes: 1000,
    };
    const foreign = await admin
      .from("report_photos")
      .insert({ ...row, storage_path: `${b.tenantId}/${report.id}/${randomUUID()}.jpg` });
    expect(foreign.error).not.toBeNull();
    const own = await admin
      .from("report_photos")
      .insert({ ...row, storage_path: `${a.tenantId}/${report.id}/${randomUUID()}.jpg` });
    expect(own.error).toBeNull();
  });

  it("financing plans and the recovery cadence must be JSON arrays", async () => {
    const fin = await admin
      .from("tenant_settings")
      .update({ financing: {} })
      .eq("tenant_id", a.tenantId);
    expect(fin.error).not.toBeNull();
    const cad = await admin
      .from("tenant_settings")
      .update({ recovery_cadence: {} })
      .eq("tenant_id", a.tenantId);
    expect(cad.error).not.toBeNull();
  });
});

describe("public pages (Plenum V4)", () => {
  it("a visit request can come from the lead (booking link), only with known creators", async () => {
    const leadA = await newLead(a.tenantId);
    const ok = await admin
      .from("appointment_requests")
      .insert({ tenant_id: a.tenantId, lead_id: leadA, created_by: "lead" })
      .select("status")
      .single();
    expect(ok.error).toBeNull();
    expect(ok.data?.status).toBe("requested");

    const leadB = await newLead(a.tenantId);
    const bad = await admin
      .from("appointment_requests")
      .insert({ tenant_id: a.tenantId, lead_id: leadB, created_by: "website" });
    expect(bad.error).not.toBeNull();
  });
});
