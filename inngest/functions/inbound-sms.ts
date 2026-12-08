import { inngest } from "@/inngest/client";
import { inboundSmsReceived } from "@/inngest/events";
import { createStaffAlert } from "@/lib/alerts/staff";
import { createSupabaseAdminClient } from "@/lib/db/admin";
import { isWithinBusinessHours } from "@/lib/sms/time-windows";
import { loadTenantContext } from "@/lib/tenant/settings";

/**
 * A lead replied. Phase 2: alert the attendant (at most once every 10 minutes per lead, so a
 * burst of texts does not become a burst of alerts). Phase 3 adds the AI reply out of hours.
 */
export const inboundSmsAlert = inngest.createFunction(
  {
    id: "inbound-sms-alert",
    triggers: [inboundSmsReceived],
    rateLimit: { key: "event.data.leadId", limit: 1, period: "10m" },
  },
  async ({ event, step }) => {
    const { tenantId, leadId, conversationId } = event.data;
    const db = createSupabaseAdminClient();

    return step.run("alert-staff", async () => {
      const conversation = await db
        .from("conversations")
        .select("state")
        .eq("tenant_id", tenantId)
        .eq("id", conversationId)
        .single();
      if (conversation.error) throw conversation.error;
      if (conversation.data.state === "opted_out") return { skipped: "opted_out" };

      const [tenant, lead] = await Promise.all([
        loadTenantContext(db, tenantId),
        db.from("leads").select("first_name").eq("tenant_id", tenantId).eq("id", leadId).single(),
      ]);
      if (lead.error) throw lead.error;

      const inHours = isWithinBusinessHours(new Date(), tenant.settings.business_hours);
      await createStaffAlert(db, {
        tenantId,
        leadId,
        kind: "lead_replied",
        title: `${lead.data.first_name ?? "A lead"} replied by text`,
        body: inHours ? "Open the inbox to answer" : "Arrived after hours",
        sms: inHours,
      });
      return { alerted: true, sms: inHours };
    });
  },
);
