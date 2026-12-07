import { generateKeyPairSync } from "node:crypto";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { ServiceAccount } from "@/lib/ads/data-manager";
import type { Json } from "@/lib/db/types";
import { MAX_ATTEMPTS, uploadPendingConversions } from "@/lib/ads/upload";
import {
  adminClient,
  anonClient,
  assertLocalDatabase,
  createTenantFixture,
  must,
  randomPhone,
  type Db,
} from "./helpers";

type Fixture = Awaited<ReturnType<typeof createTenantFixture>>;

let admin: Db;
let a: Fixture;

beforeAll(async () => {
  assertLocalDatabase();
  admin = adminClient();
  a = await createTenantFixture(admin, "AdsA");
});

async function newLead(attributed: boolean): Promise<string> {
  const lead = must(
    await admin
      .from("leads")
      .insert({ tenant_id: a.tenantId, phone: randomPhone(), first_name: "Ads" })
      .select("id")
      .single(),
  );
  if (attributed) {
    must(
      await admin
        .from("lead_attributions")
        .insert({ tenant_id: a.tenantId, lead_id: lead.id, gclid: "gclid-test" })
        .select()
        .single(),
    );
  }
  return lead.id;
}

async function uploads(leadId: string) {
  return must(
    await admin
      .from("ad_conversion_uploads")
      .select("conversion, value_cents, status")
      .eq("tenant_id", a.tenantId)
      .eq("lead_id", leadId)
      .order("created_at"),
  );
}

describe("offline conversion queue", () => {
  it("queues each tracked stage once for an ad-attributed lead", async () => {
    const leadId = await newLead(true);
    const setStage = async (stage: "qualified" | "contacting" | "won", value?: number) =>
      must(
        await admin
          .from("leads")
          .update({ stage, ...(value === undefined ? {} : { deal_value_cents: value }) })
          .eq("tenant_id", a.tenantId)
          .eq("id", leadId)
          .select(),
      );

    await setStage("qualified");
    await setStage("contacting");
    await setStage("qualified");
    await setStage("won", 1_250_000);

    expect(await uploads(leadId)).toEqual([
      { conversion: "qualified", value_cents: null, status: "pending" },
      { conversion: "won", value_cents: 1_250_000, status: "pending" },
    ]);
  });

  it("ignores leads without attribution", async () => {
    const leadId = await newLead(false);
    must(
      await admin
        .from("leads")
        .update({ stage: "qualified" })
        .eq("tenant_id", a.tenantId)
        .eq("id", leadId)
        .select(),
    );
    expect(await uploads(leadId)).toEqual([]);
  });

  it("rejects service types outside the catalogue and accepts the new ones", async () => {
    const ok = await admin
      .from("leads")
      .insert({ tenant_id: a.tenantId, phone: randomPhone(), service_type: "heat_pump" });
    expect(ok.error).toBeNull();
    const bad = await admin
      .from("leads")
      .insert({ tenant_id: a.tenantId, phone: randomPhone(), service_type: "solar" });
    expect(bad.error?.code).toBe("23514");
  });

  it("keeps landing and attribution tables closed to anonymous users", async () => {
    const anon = anonClient();
    for (const table of [
      "landing_domains",
      "landing_pages",
      "lead_attributions",
      "ad_conversion_uploads",
    ] as const) {
      const { data } = await anon.from(table).select("tenant_id");
      expect(data ?? []).toEqual([]);
    }
  });
});

describe("conversion upload job", () => {
  const account: ServiceAccount = {
    client_email: "plenum-test@example-project.iam.gserviceaccount.com",
    private_key: generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({
      type: "pkcs8",
      format: "pem",
    }) as string,
    project_id: "example-project",
  };

  async function configure(adsSettings: NonNullable<Json>) {
    must(
      await admin
        .from("tenant_settings")
        .update({ google_ads: adsSettings })
        .eq("tenant_id", a.tenantId)
        .select(),
    );
  }

  async function qualifiedLead(gclid: string | null) {
    const leadId = await newLead(false);
    must(
      await admin
        .from("lead_attributions")
        .insert({ tenant_id: a.tenantId, lead_id: leadId, gclid, utm_campaign: "job" })
        .select(),
    );
    must(
      await admin
        .from("leads")
        .update({ stage: "qualified" })
        .eq("tenant_id", a.tenantId)
        .eq("id", leadId)
        .select(),
    );
    return leadId;
  }

  async function upload(leadId: string) {
    return must(
      await admin
        .from("ad_conversion_uploads")
        .select("status, attempts, request_id, last_error")
        .eq("tenant_id", a.tenantId)
        .eq("lead_id", leadId)
        .single(),
    );
  }

  const realFetch = globalThis.fetch;
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function mockGoogle(ingest: () => Response) {
    const bodies: unknown[] = [];
    const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const href = String(url);
      if (href.startsWith("https://oauth2.googleapis.com/token")) {
        return Response.json({ access_token: "test-token", expires_in: 3600 });
      }
      if (href.startsWith("https://datamanager.googleapis.com/")) {
        bodies.push(JSON.parse(String(init?.body)));
        return ingest();
      }
      return realFetch(url, init);
    });
    vi.stubGlobal("fetch", fetchMock);
    return bodies;
  }

  it("waits while the tenant has no Google Ads ids", async () => {
    await configure({ tag_id: "AW-1" });
    const leadId = await qualifiedLead("gclid-wait");
    mockGoogle(() => Response.json({ requestId: "never" }));
    await uploadPendingConversions(admin, account);
    expect(await upload(leadId)).toMatchObject({ status: "pending", attempts: 0 });
  });

  it("sends attributed conversions once and skips leads without a click id", async () => {
    await configure({
      customer_id: "123-456-7890",
      conversion_actions: { qualified: "111", appointment_confirmed: "", won: "" },
    });
    const sentLead = await qualifiedLead("gclid-send");
    const noClick = await qualifiedLead(null);
    const bodies = mockGoogle(() => Response.json({ requestId: "req-1" }));

    await uploadPendingConversions(admin, account);
    expect(await upload(sentLead)).toMatchObject({ status: "sent", request_id: "req-1" });
    expect(await upload(noClick)).toMatchObject({ status: "skipped", last_error: "no_click_id" });
    const sent = JSON.stringify(bodies);
    expect(sent).toContain(`${sentLead}:qualified`);
    expect(sent).toContain("gclid-send");
    expect(sent).not.toContain(noClick);

    await uploadPendingConversions(admin, account);
    expect(JSON.stringify(bodies.slice(1))).not.toContain(sentLead);
  });

  it("retries failures and records an integration error", async () => {
    await configure({
      customer_id: "1234567890",
      conversion_actions: { qualified: "111", appointment_confirmed: "", won: "" },
    });
    const leadId = await qualifiedLead("gclid-fail");
    mockGoogle(() => new Response('{"error":"PERMISSION_DENIED"}', { status: 403 }));

    await uploadPendingConversions(admin, account);
    expect(await upload(leadId)).toMatchObject({ status: "pending", attempts: 1 });
    const errors = must(
      await admin
        .from("integration_errors")
        .select("provider, message")
        .eq("tenant_id", a.tenantId)
        .eq("provider", "google_ads"),
    );
    expect(errors.length).toBeGreaterThan(0);

    must(
      await admin
        .from("ad_conversion_uploads")
        .update({ attempts: MAX_ATTEMPTS - 1 })
        .eq("tenant_id", a.tenantId)
        .eq("lead_id", leadId)
        .select(),
    );
    await uploadPendingConversions(admin, account);
    expect(await upload(leadId)).toMatchObject({ status: "failed", attempts: MAX_ATTEMPTS });
  });
});
