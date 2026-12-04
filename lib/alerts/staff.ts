import "server-only";

import type { Db } from "@/lib/db/admin";
import { recordIntegrationError } from "@/lib/leads/records";
import { providerSend } from "@/lib/sms/provider";

/**
 * Alerts for the tenant's staff: always recorded in staff_alerts (panel); also sent by SMS to
 * members with receives_alerts + alert_phone when `sms` is true.
 *
 * Alert texts carry no address or message content — only what staff need to act.
 */

export type StaffAlertKind =
  | "new_lead"
  | "lead_replied"
  | "emergency"
  | "handoff"
  | "call_due"
  | "appointment_request"
  | "integration_error";

export async function createStaffAlert(
  db: Db,
  args: {
    tenantId: string;
    leadId: string | null;
    kind: StaffAlertKind;
    title: string;
    body?: string;
    sms: boolean;
  },
): Promise<{ alertId: string; smsSent: number }> {
  const alert = await db
    .from("staff_alerts")
    .insert({
      tenant_id: args.tenantId,
      lead_id: args.leadId,
      kind: args.kind,
      title: args.title,
      body: args.body ?? "",
    })
    .select("id")
    .single();
  if (alert.error) throw alert.error;

  if (!args.sms) return { alertId: alert.data.id, smsSent: 0 };

  const [recipients, sender] = await Promise.all([
    db
      .from("memberships")
      .select("alert_phone")
      .eq("tenant_id", args.tenantId)
      .eq("receives_alerts", true)
      .not("alert_phone", "is", null),
    db
      .from("phone_numbers")
      .select("e164, twilio_messaging_service_sid")
      .eq("tenant_id", args.tenantId)
      .eq("is_active", true)
      .order("created_at")
      .limit(1)
      .maybeSingle(),
  ]);
  if (recipients.error) throw recipients.error;
  if (sender.error) throw sender.error;
  if (!sender.data || recipients.data.length === 0) return { alertId: alert.data.id, smsSent: 0 };

  const text = `H SCALE: ${args.title}${args.body ? ` — ${args.body}` : ""}`;
  let smsSent = 0;
  for (const { alert_phone } of recipients.data) {
    if (!alert_phone) continue;
    try {
      await providerSend({
        from: sender.data.e164,
        to: alert_phone,
        body: text,
        messagingServiceSid: sender.data.twilio_messaging_service_sid,
      });
      smsSent++;
    } catch (error) {
      await recordIntegrationError(db, {
        tenantId: args.tenantId,
        leadId: args.leadId,
        provider: "twilio",
        operation: "staff_alert_sms",
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }

  if (smsSent > 0) {
    await db
      .from("staff_alerts")
      .update({ sms_sent_at: new Date().toISOString() })
      .eq("tenant_id", args.tenantId)
      .eq("id", alert.data.id);
  }
  return { alertId: alert.data.id, smsSent };
}
