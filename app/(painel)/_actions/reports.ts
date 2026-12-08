"use server";

import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import { z } from "zod";
import { AiNotConfiguredError, getAiClient, type ReportDraft } from "@/lib/ai/client";
import { createSupabaseAdminClient } from "@/lib/db/admin";
import type { Json } from "@/lib/db/types";
import { recordIntegrationError } from "@/lib/leads/records";
import { logHumanEvent } from "@/lib/panel/events";
import { zonedTimeToUtc } from "@/lib/panel/format";
import { getPanelContext } from "@/lib/panel/session";
import {
  LOSS_REASONS,
  MAX_PHOTO_BYTES,
  MAX_PHOTOS_PER_REPORT,
  NEXT_STEPS,
  OBJECTIONS,
  OUTCOMES,
  PHOTO_CATEGORIES,
  PHOTO_TYPES,
  stageAfterReport,
} from "@/lib/recovery/rules";

/*
 * Visit reports. The report row is written as the signed-in user (RLS: author = auth.uid()).
 * Photos go to the private "visit-photos" bucket through the admin client, always under the
 * caller's tenant; panel users only read photo rows and get short-lived signed URLs.
 */

const BUCKET = "visit-photos";
const DAY = 86_400_000;

const text = (max: number) => z.string().trim().max(max);

const reportSchema = z
  .object({
    leadId: z.uuid(),
    appointmentId: z.union([z.literal(""), z.uuid()]),
    diagnosis: text(4000),
    work: text(4000),
    recommended: text(500),
    quote: z.union([z.literal(""), z.coerce.number().min(0).max(1_000_000)]),
    customerNotes: text(4000),
    objections: z.array(z.enum(OBJECTIONS)).max(OBJECTIONS.length),
    outcome: z.enum(OUTCOMES),
    lostReason: z.union([z.literal(""), z.enum(LOSS_REASONS)]),
    nextStep: z.union([z.literal(""), z.enum(NEXT_STEPS)]),
    nextDate: z.union([z.literal(""), z.iso.date()]),
  })
  .refine((r) => !["followup", "lost"].includes(r.outcome) || r.lostReason !== "", {
    message: "reason_required",
  });

export type ReportInput = z.input<typeof reportSchema>;
export type ReportResult =
  | { ok: true; reportId: string }
  | {
      ok: false;
      error: "invalid" | "reason_required" | "value_required" | "not_found" | "duplicate" | "error";
    };

export async function createVisitReport(input: ReportInput): Promise<ReportResult> {
  const parsed = reportSchema.safeParse(input);
  if (!parsed.success) {
    const reason = parsed.error.issues.some((i) => i.message === "reason_required");
    return { ok: false, error: reason ? "reason_required" : "invalid" };
  }
  const r = parsed.data;
  const ctx = await getPanelContext();

  const { data: lead } = await ctx.db
    .from("leads")
    .select("id, stage, deal_value_cents, won_at")
    .eq("tenant_id", ctx.tenantId)
    .eq("id", r.leadId)
    .maybeSingle();
  if (!lead) return { ok: false, error: "not_found" };

  if (r.appointmentId) {
    const { data: visit } = await ctx.db
      .from("appointment_requests")
      .select("id, lead_id, status, technician_user_id")
      .eq("tenant_id", ctx.tenantId)
      .eq("id", r.appointmentId)
      .maybeSingle();
    if (!visit || visit.lead_id !== lead.id) return { ok: false, error: "not_found" };
    if (!["confirmed", "completed"].includes(visit.status)) return { ok: false, error: "invalid" };
    // Technicians report only their own visits.
    if (ctx.role === "tech" && visit.technician_user_id !== ctx.userId) {
      return { ok: false, error: "not_found" };
    }
  } else if (ctx.role === "tech") {
    return { ok: false, error: "invalid" };
  }

  // Only the owner sets quote values (Plenum: "only the owner builds quotes").
  const quoteCents = ctx.role === "owner" && r.quote !== "" ? Math.round(r.quote * 100) : null;
  const valueCents = quoteCents ?? lead.deal_value_cents;
  if (r.outcome === "won" && !valueCents) return { ok: false, error: "value_required" };

  const { data: report, error } = await ctx.db
    .from("visit_reports")
    .insert({
      tenant_id: ctx.tenantId,
      lead_id: lead.id,
      appointment_id: r.appointmentId || null,
      author_user_id: ctx.userId,
      diagnosis: r.diagnosis,
      work: r.work,
      recommended: r.recommended,
      quote_cents: quoteCents,
      customer_notes: r.customerNotes,
      objections: r.objections,
      outcome: r.outcome,
      lost_reason: r.lostReason || null,
      next_step: r.nextStep || null,
      next_date: r.nextDate || null,
    })
    .select("id")
    .single();
  if (error) return { ok: false, error: error.code === "23505" ? "duplicate" : "error" };

  // The visit is done once it has a report.
  if (r.appointmentId) {
    await ctx.db
      .from("appointment_requests")
      .update({ status: "completed" })
      .eq("tenant_id", ctx.tenantId)
      .eq("id", r.appointmentId)
      .eq("status", "confirmed");
  }

  // Lead: stage by outcome, value from the quote and the next follow-up.
  const to = stageAfterReport(lead.stage, r.outcome);
  const followUp = r.nextDate
    ? zonedTimeToUtc(r.nextDate, "09:00", ctx.tenant.timezone)
    : ["estimate", "followup"].includes(r.outcome)
      ? new Date(Date.now() + DAY)
      : null;
  const { error: leadError } = await ctx.db
    .from("leads")
    .update({
      ...(to ? { stage: to } : {}),
      ...(valueCents !== null ? { deal_value_cents: valueCents } : {}),
      ...(to === "won" ? { won_at: lead.won_at ?? new Date().toISOString() } : {}),
      ...(to === "lost" ? { lost_reason: r.lostReason } : {}),
      ...(followUp && !["won", "lost"].includes(r.outcome)
        ? { next_action_at: followUp.toISOString(), next_action: r.nextStep || "call" }
        : {}),
    })
    .eq("tenant_id", ctx.tenantId)
    .eq("id", lead.id);
  if (leadError) return { ok: false, error: "error" };

  await logHumanEvent(ctx, lead.id, "visit_report", {
    toValue: r.outcome,
    data: { report_id: report.id, text: r.diagnosis.slice(0, 140) },
  });
  if (to && to !== lead.stage) {
    await logHumanEvent(ctx, lead.id, "stage_changed", { fromValue: lead.stage, toValue: to });
  }
  refresh();
  return { ok: true, reportId: report.id };
}

/* ---------- photos ---------- */

export type PhotoResult = { ok: true } | { ok: false; error: "invalid" | "too_many" | "error" };

export async function addReportPhoto(form: FormData): Promise<PhotoResult> {
  const reportId = z.uuid().safeParse(form.get("reportId"));
  const category = z.enum(PHOTO_CATEGORIES).safeParse(form.get("category"));
  const file = form.get("file");
  if (!reportId.success || !category.success || !(file instanceof File)) {
    return { ok: false, error: "invalid" };
  }
  const ext = PHOTO_TYPES[file.type as keyof typeof PHOTO_TYPES];
  if (!ext || file.size < 1 || file.size > MAX_PHOTO_BYTES) return { ok: false, error: "invalid" };

  const ctx = await getPanelContext();
  const { data: report } = await ctx.db
    .from("visit_reports")
    .select("id, author_user_id")
    .eq("tenant_id", ctx.tenantId)
    .eq("id", reportId.data)
    .maybeSingle();
  if (!report) return { ok: false, error: "invalid" };
  if (ctx.role === "tech" && report.author_user_id !== ctx.userId) {
    return { ok: false, error: "invalid" };
  }

  const admin = createSupabaseAdminClient();
  const { count } = await admin
    .from("report_photos")
    .select("id", { count: "exact", head: true })
    .eq("tenant_id", ctx.tenantId)
    .eq("report_id", report.id);
  if ((count ?? 0) >= MAX_PHOTOS_PER_REPORT) return { ok: false, error: "too_many" };

  const path = `${ctx.tenantId}/${report.id}/${randomUUID()}.${ext}`;
  const upload = await admin.storage
    .from(BUCKET)
    .upload(path, file, { contentType: file.type, upsert: false });
  if (upload.error) return { ok: false, error: "error" };

  const { error } = await admin.from("report_photos").insert({
    tenant_id: ctx.tenantId,
    report_id: report.id,
    storage_path: path,
    category: category.data,
    content_type: file.type,
    size_bytes: file.size,
  });
  if (error) {
    await admin.storage.from(BUCKET).remove([path]);
    return { ok: false, error: "error" };
  }
  refresh();
  return { ok: true };
}

/* ---------- dictation: the AI organizes the notes ---------- */

export type DraftResult =
  { ok: true; draft: ReportDraft } | { ok: false; error: "invalid" | "not_configured" | "error" };

export async function draftReportFromNotes(
  leadId: string,
  notes: string,
  language: string,
): Promise<DraftResult> {
  const parsed = z
    .object({
      leadId: z.uuid(),
      notes: z.string().trim().min(10).max(8000),
      language: z.enum(["en", "pt"]),
    })
    .safeParse({ leadId, notes, language });
  if (!parsed.success) return { ok: false, error: "invalid" };

  const ctx = await getPanelContext();
  const { data: lead } = await ctx.db
    .from("leads")
    .select("id")
    .eq("tenant_id", ctx.tenantId)
    .eq("id", parsed.data.leadId)
    .maybeSingle();
  if (!lead) return { ok: false, error: "invalid" };

  const admin = createSupabaseAdminClient();
  const started = Date.now();
  try {
    const ai = getAiClient();
    const { result, usage, stopReason } = await ai.structureReport(
      parsed.data.notes,
      parsed.data.language,
    );
    await admin.from("ai_runs").insert({
      tenant_id: ctx.tenantId,
      lead_id: lead.id,
      purpose: "extraction",
      model: ai.classifierModel,
      input: { kind: "visit_report", notes: parsed.data.notes },
      output: { result, stop_reason: stopReason } as unknown as Json,
      input_tokens: usage.inputTokens,
      output_tokens: usage.outputTokens,
      cache_read_tokens: usage.cacheReadTokens,
      cache_write_tokens: usage.cacheWriteTokens,
      latency_ms: Date.now() - started,
      status: "ok",
    });
    return result ? { ok: true, draft: result } : { ok: false, error: "error" };
  } catch (error) {
    if (error instanceof AiNotConfiguredError) return { ok: false, error: "not_configured" };
    await recordIntegrationError(admin, {
      tenantId: ctx.tenantId,
      leadId: lead.id,
      provider: "anthropic",
      operation: "visit_report_draft",
      message: error instanceof Error ? error.message : "Report draft error",
    });
    return { ok: false, error: "error" };
  }
}
