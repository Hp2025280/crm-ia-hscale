"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/db/admin";
import type { Json, TablesUpdate } from "@/lib/db/types";
import { SERVICE_TYPES } from "@/lib/leads/services";
import { getPanelContext, isManager, type PanelContext } from "@/lib/panel/session";
import {
  AUTOMATION_KEYS,
  type AutomationKey,
  automationsSchema,
  cadenceSchema,
  EDITABLE_TEMPLATES,
  type EditableTemplate,
  TEMPLATES_REQUIRING_STOP,
  unknownPlaceholders,
  US_TIMEZONES,
  WEEK_DAYS,
} from "@/lib/tenant/editable";

/*
 * Settings and Automations pages. tenant_settings has no write policy for panel users, so
 * these actions check the role here and write with the admin client, always filtered by the
 * caller's tenant (taken from the membership, never from the form).
 */

export type SettingsResult = { ok: true } | { ok: false; error: string; detail?: string };

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

async function managerContext(): Promise<PanelContext | null> {
  const ctx = await getPanelContext();
  return isManager(ctx.role) ? ctx : null;
}

async function readSettings(tenantId: string) {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("tenant_settings")
    .select("business_hours, services, templates, cadence, automations")
    .eq("tenant_id", tenantId)
    .single();
  if (error) throw error;
  return { admin, data };
}

async function writeSettings(
  tenantId: string,
  values: TablesUpdate<"tenant_settings">,
): Promise<SettingsResult> {
  const admin = createSupabaseAdminClient();
  const { error } = await admin.from("tenant_settings").update(values).eq("tenant_id", tenantId);
  if (error) return { ok: false, error: "failed" };
  refresh();
  return { ok: true };
}

type JsonObject = { [key: string]: Json | undefined };

const record = (value: Json): JsonObject =>
  value && typeof value === "object" && !Array.isArray(value) ? value : {};

/* ---------- company ---------- */

const companySchema = z.object({
  name: z.string().trim().min(1).max(80),
  timezone: z.enum(US_TIMEZONES),
});

export async function updateCompany(input: z.input<typeof companySchema>): Promise<SettingsResult> {
  const parsed = companySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const ctx = await managerContext();
  if (!ctx) return { ok: false, error: "forbidden" };

  // tenants: RLS lets owners and managers update their own company.
  const { error } = await ctx.db
    .from("tenants")
    .update({ name: parsed.data.name, timezone: parsed.data.timezone })
    .eq("id", ctx.tenantId);
  if (error) return { ok: false, error: "failed" };

  // Business hours carry their own timezone; keep both in step.
  const { data } = await readSettings(ctx.tenantId);
  return writeSettings(ctx.tenantId, {
    business_hours: { ...record(data.business_hours), timezone: parsed.data.timezone },
  });
}

/* ---------- business hours ---------- */

const hoursSchema = z
  .object({
    days: z.array(z.enum(WEEK_DAYS)).max(7),
    start: hhmm,
    end: hhmm,
  })
  .refine((v) => v.days.length === 0 || v.start < v.end, { message: "hours" });

export async function updateHours(input: z.input<typeof hoursSchema>): Promise<SettingsResult> {
  const parsed = hoursSchema.safeParse(input);
  if (!parsed.success) {
    const hours = parsed.error.issues.some((i) => i.message === "hours");
    return { ok: false, error: hours ? "hours" : "invalid" };
  }
  const ctx = await managerContext();
  if (!ctx) return { ok: false, error: "forbidden" };

  const weekly = Object.fromEntries(
    WEEK_DAYS.map((d) => [
      d,
      parsed.data.days.includes(d) ? [{ start: parsed.data.start, end: parsed.data.end }] : [],
    ]),
  );
  const { data } = await readSettings(ctx.tenantId);
  // Saving from the panel means the company confirmed its hours.
  return writeSettings(ctx.tenantId, {
    business_hours: {
      ...record(data.business_hours),
      timezone: ctx.tenant.timezone,
      provisional: false,
      weekly,
    },
  });
}

/* ---------- services ---------- */

const serviceSchema = z.object({
  key: z.enum(SERVICE_TYPES),
  name: z.string().trim().min(1).max(60),
  questions: z.array(z.string().trim().min(1).max(300)).max(12),
});

export async function updateService(input: z.input<typeof serviceSchema>): Promise<SettingsResult> {
  const parsed = serviceSchema.safeParse({
    ...input,
    questions: (input.questions ?? []).map((q) => q.trim()).filter(Boolean),
  });
  if (!parsed.success) return { ok: false, error: "invalid" };
  const ctx = await managerContext();
  if (!ctx) return { ok: false, error: "forbidden" };

  const { data } = await readSettings(ctx.tenantId);
  const services = Array.isArray(data.services) ? [...data.services] : [];
  const next = { key: parsed.data.key, name: parsed.data.name, questions: parsed.data.questions };
  const i = services.findIndex((s) => record(s).key === parsed.data.key);
  if (i >= 0) services[i] = next;
  else services.push(next);
  return writeSettings(ctx.tenantId, { services });
}

/* ---------- service area ---------- */

export async function updateZips(text: string): Promise<SettingsResult> {
  const raw = z.string().max(20000).safeParse(text);
  if (!raw.success) return { ok: false, error: "invalid" };
  const tokens = raw.data.split(/[\s,;]+/).filter(Boolean);
  const bad = tokens.find((z5) => !/^\d{5}$/.test(z5));
  if (bad) return { ok: false, error: "zip", detail: bad.slice(0, 12) };
  const ctx = await managerContext();
  if (!ctx) return { ok: false, error: "forbidden" };
  return writeSettings(ctx.tenantId, { service_zips: [...new Set(tokens)].sort() });
}

/* ---------- SMS templates ---------- */

const templateKeys = Object.keys(EDITABLE_TEMPLATES) as [EditableTemplate, ...EditableTemplate[]];

const templateSchema = z.object({
  key: z.enum(templateKeys),
  text: z.string().trim().min(1).max(480),
});

export async function updateTemplate(
  input: z.input<typeof templateSchema>,
): Promise<SettingsResult> {
  const parsed = templateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const { key, text } = parsed.data;
  const unknown = unknownPlaceholders(key, text);
  if (unknown.length) return { ok: false, error: "placeholder", detail: unknown[0] };
  if (TEMPLATES_REQUIRING_STOP.includes(key) && !/\bSTOP\b/.test(text)) {
    return { ok: false, error: "stop" };
  }
  const ctx = await managerContext();
  if (!ctx) return { ok: false, error: "forbidden" };

  const { data } = await readSettings(ctx.tenantId);
  return writeSettings(ctx.tenantId, { templates: { ...record(data.templates), [key]: text } });
}

/* ---------- automations ---------- */

const automationSchema = z.object({
  key: z.enum(AUTOMATION_KEYS),
  on: z.boolean(),
  value: z.int().optional(),
});

/** Field that holds the timing of each automation (minutes, hours or days). */
const TIMING_FIELD: Partial<Record<AutomationKey, "minutes" | "hours" | "days">> = {
  no_contact_alert: "minutes",
  post_visit_followup: "days",
  visit_reminder: "hours",
  stalled_alert: "days",
};

export async function updateAutomation(
  input: z.input<typeof automationSchema>,
): Promise<SettingsResult> {
  const parsed = automationSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const ctx = await managerContext();
  if (!ctx) return { ok: false, error: "forbidden" };

  const { data } = await readSettings(ctx.tenantId);
  const current = automationsSchema.safeParse(data.automations);
  const base = current.success ? current.data : automationsSchema.parse({});
  const field = TIMING_FIELD[parsed.data.key];
  const item: Record<string, unknown> = { ...base[parsed.data.key], on: parsed.data.on };
  if (field && parsed.data.value !== undefined) item[field] = parsed.data.value;

  // Validate the whole object again so limits (e.g. 5–240 minutes) hold.
  const next = automationsSchema.safeParse({ ...base, [parsed.data.key]: item });
  if (!next.success) return { ok: false, error: "invalid" };
  return writeSettings(ctx.tenantId, { automations: next.data });
}

const stepSchema = z.object({
  key: z.string().min(1).max(40),
  enabled: z.boolean(),
  offset: z.int().min(0).max(43200).optional(),
});

export async function updateCadenceStep(
  input: z.input<typeof stepSchema>,
): Promise<SettingsResult> {
  const parsed = stepSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const ctx = await managerContext();
  if (!ctx) return { ok: false, error: "forbidden" };

  const { data } = await readSettings(ctx.tenantId);
  const cadence = cadenceSchema.safeParse(data.cadence);
  if (!cadence.success) return { ok: false, error: "failed" };
  const steps = cadence.data.steps.map((s) => {
    if (s.key !== parsed.data.key) return s;
    const next = { ...s, enabled: parsed.data.enabled };
    // Only steps that already have a delay may change it (the first touches stay immediate).
    if (parsed.data.offset !== undefined) {
      if (s.offset_days !== undefined) next.offset_days = Math.min(parsed.data.offset, 30);
      else if (s.offset_minutes) next.offset_minutes = parsed.data.offset;
    }
    return next;
  });
  if (!steps.some((s) => s.key === parsed.data.key)) return { ok: false, error: "invalid" };
  return writeSettings(ctx.tenantId, { cadence: { ...cadence.data, steps } as JsonObject });
}
