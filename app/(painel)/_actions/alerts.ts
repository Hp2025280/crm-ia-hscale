"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getPanelContext } from "@/lib/panel/session";

export async function acknowledgeAlert(alertId: string): Promise<{ ok: boolean }> {
  const id = z.uuid().safeParse(alertId);
  if (!id.success) return { ok: false };
  const ctx = await getPanelContext();
  const { error } = await ctx.db
    .from("staff_alerts")
    .update({ acknowledged_at: new Date().toISOString(), acknowledged_by: ctx.userId })
    .eq("tenant_id", ctx.tenantId)
    .eq("id", id.data)
    .is("acknowledged_at", null);
  if (error) throw error;
  refresh();
  return { ok: true };
}

/** Bell menu "Mark all as read": acknowledges every open alert of the company. */
export async function acknowledgeAllAlerts(): Promise<{ ok: boolean }> {
  const ctx = await getPanelContext();
  const { error } = await ctx.db
    .from("staff_alerts")
    .update({ acknowledged_at: new Date().toISOString(), acknowledged_by: ctx.userId })
    .eq("tenant_id", ctx.tenantId)
    .is("acknowledged_at", null);
  if (error) throw error;
  refresh();
  return { ok: true };
}
