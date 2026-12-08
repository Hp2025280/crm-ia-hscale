"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { zonedTimeToUtc } from "@/lib/panel/format";
import { getPanelContext } from "@/lib/panel/session";

const createSchema = z.object({
  title: z.string().trim().min(1).max(300),
  leadId: z.union([z.literal(""), z.uuid()]),
  dueDate: z.iso.date(),
  dueTime: z.string().regex(/^\d{2}:\d{2}$/),
  assignee: z.union([z.literal(""), z.uuid()]),
});

export type TaskResult = { ok: true } | { ok: false; error: "invalid" | "error" };

/** "Add task" on My Day. Due date and time are typed in the company's timezone. */
export async function createTask(input: z.input<typeof createSchema>): Promise<TaskResult> {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const ctx = await getPanelContext();
  const { title, leadId, dueDate, dueTime, assignee } = parsed.data;

  // Lead and assignee must belong to the same company (RLS hides the others).
  if (leadId) {
    const { data } = await ctx.db
      .from("leads")
      .select("id")
      .eq("tenant_id", ctx.tenantId)
      .eq("id", leadId)
      .maybeSingle();
    if (!data) return { ok: false, error: "invalid" };
  }
  if (assignee) {
    const { data } = await ctx.db
      .from("memberships")
      .select("user_id")
      .eq("tenant_id", ctx.tenantId)
      .eq("user_id", assignee)
      .maybeSingle();
    if (!data) return { ok: false, error: "invalid" };
  }

  const { error } = await ctx.db.from("tasks").insert({
    tenant_id: ctx.tenantId,
    title,
    lead_id: leadId || null,
    due_at: zonedTimeToUtc(dueDate, dueTime, ctx.tenant.timezone).toISOString(),
    assigned_user_id: assignee || ctx.userId,
    created_by: ctx.userId,
  });
  if (error) return { ok: false, error: "error" };
  refresh();
  return { ok: true };
}

export async function setTaskDone(taskId: string, done: boolean): Promise<TaskResult> {
  const id = z.uuid().safeParse(taskId);
  if (!id.success) return { ok: false, error: "invalid" };
  const ctx = await getPanelContext();
  const { error } = await ctx.db
    .from("tasks")
    .update({ done_at: done ? new Date().toISOString() : null })
    .eq("tenant_id", ctx.tenantId)
    .eq("id", id.data);
  if (error) return { ok: false, error: "error" };
  refresh();
  return { ok: true };
}

export async function deleteTask(taskId: string): Promise<TaskResult> {
  const id = z.uuid().safeParse(taskId);
  if (!id.success) return { ok: false, error: "invalid" };
  const ctx = await getPanelContext();
  const { error } = await ctx.db
    .from("tasks")
    .delete()
    .eq("tenant_id", ctx.tenantId)
    .eq("id", id.data);
  if (error) return { ok: false, error: "error" };
  refresh();
  return { ok: true };
}
