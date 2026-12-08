import "server-only";

import type { PanelContext } from "@/lib/panel/session";

/** Pipeline event written by a staff member (RLS checks actor_user_id = auth.uid()). */
export async function logHumanEvent(
  ctx: PanelContext,
  leadId: string,
  type: string,
  values: {
    fromValue?: string | null;
    toValue?: string | null;
    data?: Record<string, string | number | boolean | null>;
  } = {},
): Promise<void> {
  const { error } = await ctx.db.from("pipeline_events").insert({
    tenant_id: ctx.tenantId,
    lead_id: leadId,
    type,
    from_value: values.fromValue ?? null,
    to_value: values.toValue ?? null,
    data: values.data ?? {},
    actor_type: "human",
    actor_user_id: ctx.userId,
  });
  if (error) throw error;
}
