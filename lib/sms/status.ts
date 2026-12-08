import "server-only";

import { z } from "zod";
import { createStaffAlert } from "@/lib/alerts/staff";
import type { Db } from "@/lib/db/admin";
import { recordIntegrationError } from "@/lib/leads/records";

/** Twilio delivery status callbacks. */

export const statusCallbackSchema = z.object({
  MessageSid: z.string().min(10),
  MessageStatus: z.string().min(1),
  ErrorCode: z.string().optional(),
  ErrorMessage: z.string().optional(),
});

const RANK = { sending: 1, queued: 1, sent: 2, delivered: 3, undelivered: 3, failed: 3 } as const;
type TrackedStatus = keyof typeof RANK;

function isTracked(status: string): status is TrackedStatus {
  return status in RANK;
}

export async function handleStatusCallback(
  db: Db,
  payload: z.infer<typeof statusCallbackSchema>,
): Promise<"updated" | "ignored" | "unknown_message"> {
  const status = payload.MessageStatus.toLowerCase();
  if (!isTracked(status)) return "ignored";

  // MessageSid is globally unique, so it identifies the message (and through it, the tenant).
  const found = await db
    .from("messages")
    .select("id, tenant_id, lead_id, status")
    .eq("twilio_sid", payload.MessageSid)
    .maybeSingle();
  if (found.error) throw found.error;
  if (!found.data) return "unknown_message";
  const message = found.data;

  // Callbacks can arrive out of order: never move back (e.g. delivered -> sent).
  const current = isTracked(message.status) ? RANK[message.status] : 0;
  if (RANK[status] < current) return "ignored";

  const failed = status === "failed" || status === "undelivered";
  const update = await db
    .from("messages")
    .update({
      status,
      ...(status === "delivered" ? { delivered_at: new Date().toISOString() } : {}),
      ...(failed
        ? { error_code: payload.ErrorCode ?? null, error_message: payload.ErrorMessage ?? null }
        : {}),
    })
    .eq("tenant_id", message.tenant_id)
    .eq("id", message.id);
  if (update.error) throw update.error;

  if (failed && message.status !== status) {
    await recordIntegrationError(db, {
      tenantId: message.tenant_id,
      leadId: message.lead_id,
      provider: "twilio",
      operation: "sms_delivery",
      message: `SMS ${status}${payload.ErrorCode ? ` (error ${payload.ErrorCode})` : ""}`,
      errorCode: payload.ErrorCode ?? null,
      context: { message_id: message.id },
    });
    await createStaffAlert(db, {
      tenantId: message.tenant_id,
      leadId: message.lead_id,
      kind: "integration_error",
      title: "SMS not delivered",
      body: payload.ErrorCode ? `Twilio error ${payload.ErrorCode}` : undefined,
      sms: false,
    });
  }
  return "updated";
}
