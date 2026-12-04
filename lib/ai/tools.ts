import "server-only";

import type { BetaTool } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { z } from "zod";
import { createStaffAlert } from "@/lib/alerts/staff";
import type { Db } from "@/lib/db/admin";
import type { Database, Json } from "@/lib/db/types";
import { logEvent, recordOptOut } from "@/lib/leads/records";
import { localParts, nextBusinessOpening } from "@/lib/sms/time-windows";
import type { TenantContext } from "@/lib/tenant/settings";

/**
 * Tools of the conversation model (rule 3).
 *
 * - tenant_id, lead_id and conversation_id come from ToolContext (the server), never from the
 *   model. No tool takes an id as an argument.
 * - Every input is validated with zod; failures return a structured error so the model can
 *   correct itself instead of inventing.
 * - Schemas are written by hand (explicit) and use `strict: true`; every property is required
 *   and nullable, which strict mode handles well.
 */

export type ToolContext = {
  db: Db;
  tenant: TenantContext;
  leadId: string;
  conversationId: string;
  now: Date;
  /** Filled by tools; applied by the agent after the reply is sent. */
  effects: { handoff: boolean; optedOut: boolean };
};

export type ToolResult =
  { ok: true; data: Record<string, unknown> } | { ok: false; error: string; message: string };

const ok = (data: Record<string, unknown> = {}): ToolResult => ({ ok: true, data });
const fail = (error: string, message: string): ToolResult => ({ ok: false, error, message });

const nullableString = { type: ["string", "null"] } as const;

function tool(name: string, description: string, properties: Record<string, unknown>): BetaTool {
  return {
    name,
    description,
    strict: true,
    input_schema: {
      type: "object",
      properties,
      required: Object.keys(properties),
      additionalProperties: false,
    },
  };
}

const SERVICE_TYPES = [
  "repair",
  "replacement",
  "new_installation",
  "maintenance",
  "duct_cleaning",
  "other",
] as const;
const PERIODS = ["morning", "afternoon", "evening", "any"] as const;
const HANDOFF_REASONS = [
  "lead_requested_human",
  "qualified",
  "ai_uncertain",
  "out_of_scope",
  "other",
] as const;

export const TOOL_DEFINITIONS: BetaTool[] = [
  tool(
    "get_lead_context",
    "Returns the lead's current saved details, qualification answers and any open appointment request.",
    {},
  ),
  tool(
    "update_lead_fields",
    "Saves details the lead gave. Pass null for anything not provided in this call. Never guess values.",
    {
      first_name: nullableString,
      last_name: nullableString,
      email: nullableString,
      address_line1: { ...nullableString, description: "Street address, e.g. 12 Main St" },
      city: nullableString,
      state: { ...nullableString, description: "Two-letter US state, e.g. MA" },
      zip: { ...nullableString, description: "5-digit ZIP code" },
      service_type: { anyOf: [{ type: "string", enum: SERVICE_TYPES }, { type: "null" }] },
      property_type: {
        anyOf: [{ type: "string", enum: ["residential", "commercial"] }, { type: "null" }],
      },
      urgency: { anyOf: [{ type: "string", enum: ["urgent", "normal", "low"] }, { type: "null" }] },
      answers: {
        anyOf: [
          {
            type: "array",
            items: {
              type: "object",
              properties: { question: { type: "string" }, answer: { type: "string" } },
              required: ["question", "answer"],
              additionalProperties: false,
            },
          },
          { type: "null" },
        ],
        description: "Answers to qualification questions, in the lead's words",
      },
    },
  ),
  tool("check_service_area", "Checks whether a ZIP code is in the company's service area.", {
    zip: { type: "string", description: "5-digit ZIP code" },
  }),
  tool(
    "request_appointment",
    "Records the lead's preferred day and part of the day for a visit. The team confirms the actual time later; this does NOT book anything. Only after check_service_area returned covered for the lead's saved ZIP.",
    {
      preferred_date: {
        ...nullableString,
        description: "YYYY-MM-DD in the company's timezone, or null if any day works",
      },
      preferred_period: { type: "string", enum: PERIODS },
      notes: { ...nullableString, description: "Anything else about timing or access" },
    },
  ),
  tool("request_appointment_change", "The lead wants to change an existing appointment request.", {
    preferred_date: nullableString,
    preferred_period: { type: "string", enum: PERIODS },
    notes: nullableString,
  }),
  tool(
    "handoff_to_human",
    "Passes the conversation to the office team. After your reply the AI stops answering this lead.",
    {
      reason: { type: "string", enum: HANDOFF_REASONS },
      summary: {
        type: "string",
        description:
          "2-4 sentences for the team: problem, answers collected, what the lead wants next",
      },
    },
  ),
  tool(
    "schedule_callback",
    "The lead asked to be called at a certain time. Creates a call task for the team.",
    {
      when: { type: "string", description: "When the lead wants the call, in their words" },
      summary: { type: "string", description: "One sentence on why they want the call" },
    },
  ),
  tool("mark_opt_out", "The lead asked to stop receiving messages.", {}),
];

// ---------------------------------------------------------------------------
// Input validation
// ---------------------------------------------------------------------------

const optionalText = z.string().trim().max(200).nullable();

const updateLeadSchema = z.object({
  first_name: optionalText,
  last_name: optionalText,
  email: z.email().nullable(),
  address_line1: optionalText,
  city: optionalText,
  state: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, "two-letter state code")
    .nullable(),
  zip: z
    .string()
    .trim()
    .regex(/^\d{5}(-\d{4})?$/, "5-digit ZIP code")
    .nullable(),
  service_type: z.enum(SERVICE_TYPES).nullable(),
  property_type: z.enum(["residential", "commercial"]).nullable(),
  urgency: z.enum(["urgent", "normal", "low"]).nullable(),
  answers: z
    .array(
      z.object({
        question: z.string().trim().min(1).max(300),
        answer: z.string().trim().min(1).max(500),
      }),
    )
    .max(10)
    .nullable(),
});

const zipSchema = z.object({
  zip: z
    .string()
    .trim()
    .regex(/^\d{5}(-\d{4})?$/, "5-digit ZIP code"),
});

const appointmentSchema = z.object({
  preferred_date: z.iso.date().nullable(),
  preferred_period: z.enum(PERIODS),
  notes: z.string().trim().max(500).nullable(),
});

const handoffSchema = z.object({
  reason: z.enum(HANDOFF_REASONS),
  summary: z.string().trim().min(1).max(1000),
});

const callbackSchema = z.object({
  when: z.string().trim().min(1).max(200),
  summary: z.string().trim().min(1).max(500),
});

const emptySchema = z.object({}).strict();

// ---------------------------------------------------------------------------
// Execution
// ---------------------------------------------------------------------------

export async function executeTool(
  ctx: ToolContext,
  name: string,
  rawInput: unknown,
): Promise<ToolResult> {
  switch (name) {
    case "get_lead_context":
      return withInput(emptySchema, rawInput, () => getLeadContext(ctx));
    case "update_lead_fields":
      return withInput(updateLeadSchema, rawInput, (input) => updateLeadFields(ctx, input));
    case "check_service_area":
      return withInput(zipSchema, rawInput, async (input) =>
        ok({ status: serviceAreaStatus(ctx, input.zip) }),
      );
    case "request_appointment":
      return withInput(appointmentSchema, rawInput, (input) => requestAppointment(ctx, input));
    case "request_appointment_change":
      return withInput(appointmentSchema, rawInput, (input) =>
        requestAppointmentChange(ctx, input),
      );
    case "handoff_to_human":
      return withInput(handoffSchema, rawInput, (input) => handoff(ctx, input));
    case "schedule_callback":
      return withInput(callbackSchema, rawInput, (input) => scheduleCallback(ctx, input));
    case "mark_opt_out":
      return withInput(emptySchema, rawInput, () => markOptOut(ctx));
    default:
      return fail("unknown_tool", `There is no tool named ${name}.`);
  }
}

async function withInput<T>(
  schema: z.ZodType<T>,
  raw: unknown,
  run: (input: T) => Promise<ToolResult>,
): Promise<ToolResult> {
  const parsed = schema.safeParse(raw ?? {});
  if (!parsed.success) {
    return fail(
      "invalid_input",
      parsed.error.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; "),
    );
  }
  return run(parsed.data);
}

async function loadLead(ctx: ToolContext) {
  const { data, error } = await ctx.db
    .from("leads")
    .select(
      "id, first_name, last_name, email, address_line1, city, state, zip, service_type, property_type, urgency, stage, qualification",
    )
    .eq("tenant_id", ctx.tenant.id)
    .eq("id", ctx.leadId)
    .single();
  if (error) throw error;
  return data;
}

async function openAppointmentRequest(ctx: ToolContext) {
  const { data, error } = await ctx.db
    .from("appointment_requests")
    .select("id, status, preferred_date, preferred_period, preferred_notes")
    .eq("tenant_id", ctx.tenant.id)
    .eq("lead_id", ctx.leadId)
    .in("status", ["requested", "confirmed", "change_requested"])
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function getLeadContext(ctx: ToolContext): Promise<ToolResult> {
  const [lead, request] = await Promise.all([loadLead(ctx), openAppointmentRequest(ctx)]);
  const { id: _id, ...details } = lead;
  void _id;
  return ok({ lead: details, open_appointment_request: request && { ...request, id: undefined } });
}

async function updateLeadFields(
  ctx: ToolContext,
  input: z.infer<typeof updateLeadSchema>,
): Promise<ToolResult> {
  const { answers, ...fields } = input;
  const patch: Database["public"]["Tables"]["leads"]["Update"] = {};
  for (const [key, value] of Object.entries(fields)) {
    if (value !== null && value !== "") (patch as Record<string, unknown>)[key] = value;
  }

  if (answers && answers.length > 0) {
    const lead = await loadLead(ctx);
    const current =
      lead.qualification &&
      typeof lead.qualification === "object" &&
      !Array.isArray(lead.qualification)
        ? (lead.qualification as Record<string, Json>)
        : {};
    const previous =
      current.answers && typeof current.answers === "object" && !Array.isArray(current.answers)
        ? (current.answers as Record<string, Json>)
        : {};
    const merged: Record<string, Json> = { ...previous };
    for (const a of answers) merged[a.question] = a.answer;
    patch.qualification = { ...current, answers: merged };
  }

  if (Object.keys(patch).length === 0) return ok({ saved: [] });

  const { error } = await ctx.db
    .from("leads")
    .update(patch)
    .eq("tenant_id", ctx.tenant.id)
    .eq("id", ctx.leadId);
  if (error) {
    if (error.code === "23514")
      return fail("invalid_input", "A value was rejected by the database. Check state/ZIP format.");
    throw error;
  }
  return ok({ saved: Object.keys(patch) });
}

function serviceAreaStatus(ctx: ToolContext, zip: string): "covered" | "not_covered" | "unknown" {
  const zips = ctx.tenant.settings.service_zips;
  if (zips.length === 0) return "unknown";
  return zips.includes(zip.slice(0, 5)) ? "covered" : "not_covered";
}

function validatePreferredDate(ctx: ToolContext, date: string | null): ToolResult | null {
  if (!date) return null;
  const today = localParts(ctx.now, ctx.tenant.timezone).date;
  if (date < today)
    return fail("invalid_date", `The date ${date} is in the past (today is ${today}).`);
  const limit = new Date(ctx.now.getTime() + 60 * 24 * 60 * 60_000).toISOString().slice(0, 10);
  if (date > limit)
    return fail(
      "invalid_date",
      "The date is more than 60 days away. Ask for a closer date or hand off.",
    );
  return null;
}

async function requestAppointment(
  ctx: ToolContext,
  input: z.infer<typeof appointmentSchema>,
): Promise<ToolResult> {
  const lead = await loadLead(ctx);
  if (!lead.zip) {
    return fail(
      "missing_zip",
      "Save the lead's ZIP code with update_lead_fields and check it with check_service_area first.",
    );
  }
  const area = serviceAreaStatus(ctx, lead.zip);
  if (area !== "covered") {
    return fail(
      "service_area_not_confirmed",
      `The saved ZIP is ${area === "unknown" ? "not verifiable" : "outside the service area"}. Do not record an appointment request; hand off to the team.`,
    );
  }
  const dateError = validatePreferredDate(ctx, input.preferred_date);
  if (dateError) return dateError;

  const { data, error } = await ctx.db
    .from("appointment_requests")
    .insert({
      tenant_id: ctx.tenant.id,
      lead_id: ctx.leadId,
      service_type: lead.service_type,
      preferred_date: input.preferred_date,
      preferred_period: input.preferred_period,
      preferred_notes: input.notes,
      created_by: "ai",
    })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") {
      return fail(
        "already_open",
        "This lead already has an open appointment request. Use request_appointment_change.",
      );
    }
    throw error;
  }

  const stage = await ctx.db
    .from("leads")
    .update({ stage: "appointment_requested" })
    .eq("tenant_id", ctx.tenant.id)
    .eq("id", ctx.leadId)
    .in("stage", ["new", "contacting", "qualified"]);
  if (stage.error) throw stage.error;

  await logEvent(ctx.db, {
    tenantId: ctx.tenant.id,
    leadId: ctx.leadId,
    type: "appointment_requested",
    actorType: "ai",
    data: { appointment_request_id: data.id },
  });
  await createStaffAlert(ctx.db, {
    tenantId: ctx.tenant.id,
    leadId: ctx.leadId,
    kind: "appointment_request",
    title: `Visit request from ${lead.first_name ?? "a lead"}`,
    body: "Confirm a time in the panel",
    sms: false,
  });
  return ok({
    recorded: true,
    note: "Tell the lead the team will confirm the exact time. Nothing is booked yet.",
  });
}

async function requestAppointmentChange(
  ctx: ToolContext,
  input: z.infer<typeof appointmentSchema>,
): Promise<ToolResult> {
  const request = await openAppointmentRequest(ctx);
  if (!request) return fail("no_open_request", "There is no open appointment request to change.");
  const dateError = validatePreferredDate(ctx, input.preferred_date);
  if (dateError) return dateError;

  const { error } = await ctx.db
    .from("appointment_requests")
    .update({
      status: request.status === "confirmed" ? "change_requested" : request.status,
      preferred_date: input.preferred_date,
      preferred_period: input.preferred_period,
      preferred_notes: input.notes,
    })
    .eq("tenant_id", ctx.tenant.id)
    .eq("id", request.id);
  if (error) throw error;

  await createStaffAlert(ctx.db, {
    tenantId: ctx.tenant.id,
    leadId: ctx.leadId,
    kind: "appointment_request",
    title: "Lead asked to change a visit",
    body: "Review the request in the panel",
    sms: false,
  });
  return ok({ recorded: true, note: "Tell the lead the team will confirm the change." });
}

/** Opens (or reuses) the callback task for the attendant, due at the next business opening. */
async function ensureCallbackTask(ctx: ToolContext, notes: string): Promise<void> {
  const due = nextBusinessOpening(ctx.now, ctx.tenant.settings.business_hours) ?? ctx.now;
  const { error } = await ctx.db.from("call_tasks").insert({
    tenant_id: ctx.tenant.id,
    lead_id: ctx.leadId,
    kind: "callback",
    due_at: due.toISOString(),
    notes,
  });
  if (!error) return;
  if (error.code !== "23505") throw error;
  // Already one open callback: keep it and add the newest notes.
  const update = await ctx.db
    .from("call_tasks")
    .update({ notes })
    .eq("tenant_id", ctx.tenant.id)
    .eq("lead_id", ctx.leadId)
    .eq("kind", "callback")
    .in("status", ["pending", "in_progress"]);
  if (update.error) throw update.error;
}

async function handoff(
  ctx: ToolContext,
  input: z.infer<typeof handoffSchema>,
): Promise<ToolResult> {
  if (ctx.effects.handoff) return ok({ already_handed_off: true });

  const { error } = await ctx.db.from("handoffs").insert({
    tenant_id: ctx.tenant.id,
    lead_id: ctx.leadId,
    conversation_id: ctx.conversationId,
    reason: input.reason,
    summary: input.summary,
    requested_by: "ai",
  });
  if (error) throw error;

  if (input.reason === "qualified") {
    const stage = await ctx.db
      .from("leads")
      .update({ stage: "qualified" })
      .eq("tenant_id", ctx.tenant.id)
      .eq("id", ctx.leadId)
      .in("stage", ["new", "contacting"]);
    if (stage.error) throw stage.error;
  }

  await ensureCallbackTask(ctx, input.summary);
  await createStaffAlert(ctx.db, {
    tenantId: ctx.tenant.id,
    leadId: ctx.leadId,
    kind: "handoff",
    title:
      input.reason === "qualified"
        ? "Lead qualified by the AI"
        : "The AI passed a conversation to you",
    body: "Open the lead in the panel",
    sms: false,
  });
  ctx.effects.handoff = true;
  return ok({
    handed_off: true,
    note: "Tell the lead the team will contact them during business hours. The AI stops answering after this reply.",
  });
}

async function scheduleCallback(
  ctx: ToolContext,
  input: z.infer<typeof callbackSchema>,
): Promise<ToolResult> {
  await ensureCallbackTask(ctx, `Lead asked for a call: ${input.when}. ${input.summary}`);
  await logEvent(ctx.db, {
    tenantId: ctx.tenant.id,
    leadId: ctx.leadId,
    type: "callback_requested",
    actorType: "ai",
    data: {},
  });
  return ok({
    recorded: true,
    note: "Tell the lead the team will call; do not promise the exact time.",
  });
}

async function markOptOut(ctx: ToolContext): Promise<ToolResult> {
  const lead = await ctx.db
    .from("leads")
    .select("phone")
    .eq("tenant_id", ctx.tenant.id)
    .eq("id", ctx.leadId)
    .single();
  if (lead.error) throw lead.error;
  await recordOptOut(ctx.db, {
    tenantId: ctx.tenant.id,
    leadId: ctx.leadId,
    phone: lead.data.phone,
    source: "natural_language",
    messageId: null,
  });
  ctx.effects.optedOut = true;
  return ok({
    opted_out: true,
    note: "Do not write a reply; the confirmation is sent automatically.",
  });
}
