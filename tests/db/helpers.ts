import { createHash, randomInt, randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";

/**
 * Helpers for database tests. They run against the LOCAL Supabase (npm run db:start) using
 * the keys in .env.local, and create their own tenants and users with random names.
 */

export type Db = SupabaseClient<Database>;

function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is missing. Run the DB tests with .env.local filled in.`);
  return value;
}

export function assertLocalDatabase() {
  const url = env("NEXT_PUBLIC_SUPABASE_URL");
  const host = new URL(url).hostname;
  if (host !== "127.0.0.1" && host !== "localhost") {
    throw new Error(`DB tests only run against the local Supabase, not ${url}.`);
  }
}

const clientOptions = { auth: { persistSession: false, autoRefreshToken: false } };

export function adminClient(): Db {
  return createClient<Database>(
    env("NEXT_PUBLIC_SUPABASE_URL"),
    env("SUPABASE_SECRET_KEY"),
    clientOptions,
  );
}

export function anonClient(): Db {
  return createClient<Database>(
    env("NEXT_PUBLIC_SUPABASE_URL"),
    env("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"),
    clientOptions,
  );
}

export function randomPhone(): string {
  return `+1617555${String(randomInt(0, 10_000)).padStart(4, "0")}`;
}

export function uniqueSlug(prefix: string): string {
  return `${prefix}-${randomUUID().slice(0, 8)}`;
}

/** Creates a confirmed user and returns a client signed in as that user. */
export async function createUser(admin: Db): Promise<{ userId: string; client: Db }> {
  const email = `test-${randomUUID()}@example.test`;
  const password = randomUUID();
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) throw created.error;

  const client = anonClient();
  const signedIn = await client.auth.signInWithPassword({ email, password });
  if (signedIn.error) throw signedIn.error;

  return { userId: created.data.user.id, client };
}

export function must<T>(result: { data: T; error: unknown }): NonNullable<T> {
  if (result.error) throw result.error;
  if (result.data === null || result.data === undefined) throw new Error("Expected data, got null");
  return result.data;
}

/** Valid tenant settings: Mon-Fri 08:00-15:00 New York, quiet hours 08:00-21:00. */
export const TEST_SETTINGS = {
  business_hours: {
    timezone: "America/New_York",
    weekly: {
      mon: [{ start: "08:00", end: "15:00" }],
      tue: [{ start: "08:00", end: "15:00" }],
      wed: [{ start: "08:00", end: "15:00" }],
      thu: [{ start: "08:00", end: "15:00" }],
      fri: [{ start: "08:00", end: "15:00" }],
      sat: [],
      sun: [],
    },
  },
  services: [
    { key: "repair", name: "Repair", questions: ["Is your system completely down?"] },
    { key: "maintenance", name: "Maintenance", questions: ["When was your last service?"] },
  ],
  service_zips: ["02101", "02134"],
  faq: [{ topic: "prices_and_fees", answer: "Do not mention any price." }],
  tone: "Friendly and short.",
  quiet_hours: { start: "08:00", end: "21:00" },
  templates: {
    emergency: "Test emergency text: leave the home and call 911.",
    welcome_in_hours: "Hi {first_name}, welcome. Reply STOP to opt out.",
    welcome_after_hours: "Hi {first_name}, we are closed. Reply STOP to opt out.",
    opt_out_confirmation: "You are unsubscribed. Reply START to resubscribe.",
  },
  consent_texts: { "test-v1": "I agree to receive texts and calls (test)." },
};

/** A tenant with one row in every tenant-scoped table. */
export async function createTenantFixture(admin: Db, name: string) {
  const tenant = must(
    await admin
      .from("tenants")
      .insert({ name, slug: uniqueSlug(name.toLowerCase()), timezone: "America/New_York" })
      .select()
      .single(),
  );
  const tenantId = tenant.id;

  must(
    await admin
      .from("tenant_settings")
      .insert({ tenant_id: tenantId, ...TEST_SETTINGS })
      .select()
      .single(),
  );

  const businessNumber = randomPhone();
  must(
    await admin
      .from("phone_numbers")
      .insert({ tenant_id: tenantId, e164: businessNumber })
      .select()
      .single(),
  );
  const formKey = `test-key-${randomUUID()}`;
  const source = must(
    await admin
      .from("lead_sources")
      .insert({
        tenant_id: tenantId,
        slug: "form",
        name: "Form",
        kind: "web_form",
        public_key_hash: createHash("sha256").update(formKey).digest("hex"),
      })
      .select()
      .single(),
  );
  must(
    await admin
      .from("lead_sources")
      .insert({ tenant_id: tenantId, slug: "inbound-sms", name: "SMS", kind: "sms_inbound" })
      .select(),
  );

  const leadPhone = randomPhone();
  const lead = must(
    await admin
      .from("leads")
      .insert({ tenant_id: tenantId, phone: leadPhone, source_id: source.id, first_name: name })
      .select()
      .single(),
  );
  const conversation = must(
    await admin
      .from("conversations")
      .insert({ tenant_id: tenantId, lead_id: lead.id })
      .select()
      .single(),
  );
  const message = must(
    await admin
      .from("messages")
      .insert({
        tenant_id: tenantId,
        conversation_id: conversation.id,
        lead_id: lead.id,
        direction: "inbound",
        sender_type: "lead",
        body: "My AC stopped working",
        from_e164: leadPhone,
        to_e164: businessNumber,
        twilio_sid: `SM${randomUUID().replaceAll("-", "")}`,
        status: "received",
      })
      .select()
      .single(),
  );

  const leadRef = { tenant_id: tenantId, lead_id: lead.id };
  must(
    await admin
      .from("consents")
      .insert({
        ...leadRef,
        phone: leadPhone,
        channels: ["sms", "calls"],
        consent_text: "I agree to receive texts and calls.",
        consent_text_version: "test-v1",
        captured_at: new Date().toISOString(),
      })
      .select()
      .single(),
  );
  must(
    await admin
      .from("opt_outs")
      .insert({ tenant_id: tenantId, phone: randomPhone(), source: "stop_keyword" })
      .select()
      .single(),
  );
  must(
    await admin
      .from("handoffs")
      .insert({
        ...leadRef,
        conversation_id: conversation.id,
        reason: "lead_replied",
        requested_by: "system",
      })
      .select()
      .single(),
  );
  const callTask = must(
    await admin
      .from("call_tasks")
      .insert({ ...leadRef, kind: "first_call", due_at: new Date().toISOString() })
      .select()
      .single(),
  );
  must(
    await admin
      .from("staff_alerts")
      .insert({ ...leadRef, kind: "new_lead", title: "New lead" })
      .select()
      .single(),
  );
  const appointment = must(
    await admin
      .from("appointment_requests")
      .insert({ ...leadRef, preferred_period: "morning", created_by: "ai" })
      .select()
      .single(),
  );
  must(
    await admin
      .from("scheduled_jobs")
      .insert({
        ...leadRef,
        kind: "cadence_sms",
        step_key: "day3_sms",
        run_at: new Date().toISOString(),
      })
      .select()
      .single(),
  );
  must(
    await admin
      .from("pipeline_events")
      .insert({ ...leadRef, type: "lead_created", actor_type: "system" })
      .select()
      .single(),
  );
  must(
    await admin
      .from("ai_runs")
      .insert({
        ...leadRef,
        conversation_id: conversation.id,
        purpose: "conversation",
        model: "test-model",
        input: {},
        status: "ok",
      })
      .select()
      .single(),
  );
  must(
    await admin
      .from("tasks")
      .insert({ ...leadRef, title: "Follow up", due_at: new Date().toISOString() })
      .select()
      .single(),
  );
  const report = must(
    await admin
      .from("visit_reports")
      .insert({ ...leadRef, appointment_id: appointment.id, outcome: "visited" })
      .select()
      .single(),
  );
  must(
    await admin
      .from("report_photos")
      .insert({
        tenant_id: tenantId,
        report_id: report.id,
        storage_path: `${tenantId}/${report.id}/${randomUUID()}.jpg`,
        content_type: "image/jpeg",
        size_bytes: 1000,
      })
      .select()
      .single(),
  );
  must(
    await admin
      .from("lead_quotes")
      .insert({ ...leadRef, options: [] })
      .select()
      .single(),
  );
  const landingHost = `${uniqueSlug("lp")}.test`;
  must(
    await admin
      .from("landing_domains")
      .insert({ host: landingHost, tenant_id: tenantId })
      .select()
      .single(),
  );
  const landingPage = must(
    await admin
      .from("landing_pages")
      .insert({ tenant_id: tenantId, slug: "hvac", source_id: source.id, content: {} })
      .select()
      .single(),
  );
  must(
    await admin
      .from("lead_attributions")
      .insert({ ...leadRef, source_id: source.id, gclid: "test-gclid", utm_campaign: "test" })
      .select()
      .single(),
  );
  must(
    await admin
      .from("ad_conversion_uploads")
      .insert({ ...leadRef, conversion: "qualified", occurred_at: new Date().toISOString() })
      .select()
      .single(),
  );
  must(
    await admin
      .from("integration_errors")
      .insert({ tenant_id: tenantId, provider: "twilio", operation: "send", message: "test" })
      .select()
      .single(),
  );

  return {
    tenantId,
    businessNumber,
    leadPhone,
    formKey,
    lead,
    conversation,
    message,
    callTask,
    appointment,
    landingHost,
    landingPage,
  };
}

export const TENANT_TABLES = [
  "tenant_settings",
  "memberships",
  "phone_numbers",
  "lead_sources",
  "leads",
  "consents",
  "opt_outs",
  "conversations",
  "messages",
  "handoffs",
  "call_tasks",
  "staff_alerts",
  "appointment_requests",
  "scheduled_jobs",
  "pipeline_events",
  "ai_runs",
  "integration_errors",
  "landing_domains",
  "landing_pages",
  "lead_attributions",
  "ad_conversion_uploads",
  "tasks",
  "visit_reports",
  "report_photos",
  "lead_quotes",
] as const;
