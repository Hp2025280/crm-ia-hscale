import { inngest } from "@/inngest/client";
import { leadCreated } from "@/inngest/events";
import { createStaffAlert } from "@/lib/alerts/staff";
import { createSupabaseAdminClient } from "@/lib/db/admin";
import { type SpamSignal, spamSignalsOf } from "@/lib/leads/spam";
import { maskPhone } from "@/lib/sms/phone";
import { sendSms } from "@/lib/sms/send";
import { getTemplate, renderTemplate } from "@/lib/sms/templates";
import {
  isWithinBusinessHours,
  isWithinQuietHoursWindow,
  nextBusinessOpening,
  nextQuietHoursOpening,
} from "@/lib/sms/time-windows";
import { isStepEnabled } from "@/lib/tenant/editable";
import { loadTenantContext } from "@/lib/tenant/settings";

/**
 * First steps for a new lead (playbook "speed to lead"):
 *   1. alert the attendant (SMS only during business hours; always in the panel)
 *   2. create the "first call" task (now, or at the next business opening)
 *   3. send the welcome SMS (in-hours or after-hours text), waiting for the quiet-hours
 *      window when needed
 * Owners can switch off the alert SMS, the first-call task and the welcome SMS on the
 * Automations page. Leads without SMS consent (site form with no checkbox) get the alert and
 * the call task; the welcome SMS is refused by sendSms and recorded as blocked (no_consent). The rest of the cadence is Phase 5.
 * Leads with spam signals (lib/leads/spam.ts) get the panel alert only: no alert SMS, no
 * welcome SMS, and no call task when the form was sent by an automated browser.
 */
const SPAM_REASON: Record<SpamSignal, string> = {
  automated_browser: "Sent by an automated browser (bot)",
  zip_outside_area: "ZIP outside the service area",
};

export const newLead = inngest.createFunction(
  { id: "new-lead", triggers: [leadCreated], concurrency: { key: "event.data.leadId", limit: 1 } },
  async ({ event, step }) => {
    const { tenantId, leadId } = event.data;
    const db = createSupabaseAdminClient();

    const ctx = await step.run("load-context", async () => {
      const tenant = await loadTenantContext(db, tenantId);
      const lead = await db
        .from("leads")
        .select("first_name, phone, timezone, service_type, qualification")
        .eq("tenant_id", tenantId)
        .eq("id", leadId)
        .single();
      if (lead.error) throw lead.error;
      const consents = await db
        .from("consents")
        .select("id", { count: "exact", head: true })
        .eq("tenant_id", tenantId)
        .eq("lead_id", leadId);
      if (consents.error) throw consents.error;
      const now = new Date();
      const inBusinessHours = isWithinBusinessHours(now, tenant.settings.business_hours);
      const opening = inBusinessHours
        ? now
        : nextBusinessOpening(now, tenant.settings.business_hours);
      return {
        inBusinessHours,
        firstCallDueAt: (opening ?? now).toISOString(),
        leadTimezone: lead.data.timezone ?? tenant.timezone,
        firstName: lead.data.first_name,
        maskedPhone: maskPhone(lead.data.phone),
        serviceType: lead.data.service_type,
        spamSignals: spamSignalsOf(lead.data.qualification),
        // Site forms without the SMS checkbox: no automated texts, the team calls.
        smsConsent: (consents.count ?? 0) > 0,
        alertSms: tenant.settings.automations.new_lead_alert.on,
        firstCall: isStepEnabled(tenant.settings.cadence, "first_call"),
        welcome: isStepEnabled(tenant.settings.cadence, "welcome_sms"),
      };
    });

    const suspected = ctx.spamSignals.length > 0;

    await step.run("alert-staff", async () => {
      const service =
        ctx.serviceType === "unknown" ? "" : ` (${ctx.serviceType.replace("_", " ")})`;
      if (suspected) {
        await createStaffAlert(db, {
          tenantId,
          leadId,
          kind: "new_lead",
          title: `Check this lead: ${ctx.firstName ?? "unknown name"}${service}`,
          body: `${ctx.spamSignals.map((s) => SPAM_REASON[s]).join(" · ")}. No automatic texts were sent; check the lead before calling.`,
          sms: false,
        });
        return;
      }
      await createStaffAlert(db, {
        tenantId,
        leadId,
        kind: "new_lead",
        title: `New lead: ${ctx.firstName ?? "unknown name"}${service}`,
        body:
          (ctx.inBusinessHours ? `Call now. Phone ${ctx.maskedPhone}` : "Arrived after hours") +
          (ctx.smsConsent ? "" : " · No SMS consent: call, no automatic texts"),
        sms: ctx.inBusinessHours && ctx.alertSms,
      });
    });

    if (ctx.firstCall && !ctx.spamSignals.includes("automated_browser"))
      await step.run("create-first-call-task", async () => {
        const { error } = await db.from("call_tasks").insert({
          tenant_id: tenantId,
          lead_id: leadId,
          kind: "first_call",
          due_at: ctx.firstCallDueAt,
        });
        // 23505: the task already exists (retry) — fine.
        if (error && error.code !== "23505") throw error;
      });

    if (!ctx.welcome) return { welcome: "disabled", inBusinessHours: ctx.inBusinessHours };

    if (suspected) {
      await step.run("skip-welcome-sms", async () => {
        const { error } = await db.from("scheduled_jobs").upsert(
          {
            tenant_id: tenantId,
            lead_id: leadId,
            kind: "cadence_sms",
            step_key: "welcome_sms",
            cycle: 1,
            run_at: new Date().toISOString(),
            status: "skipped",
            skip_reason: "suspected_spam",
          },
          { onConflict: "tenant_id,lead_id,step_key,cycle" },
        );
        if (error) throw error;
      });
      return { welcome: "suspected_spam", spamSignals: ctx.spamSignals };
    }

    // Welcome SMS respects the quiet-hours window in the lead's timezone.
    const waitUntil = await step.run("check-quiet-hours", async () => {
      const tenant = await loadTenantContext(db, tenantId);
      const now = new Date();
      if (isWithinQuietHoursWindow(now, ctx.leadTimezone, tenant.settings.quiet_hours)) return null;
      return (
        nextQuietHoursOpening(now, ctx.leadTimezone, tenant.settings.quiet_hours)?.toISOString() ??
        null
      );
    });
    if (waitUntil) await step.sleepUntil("wait-for-quiet-hours", waitUntil);

    const welcome = await step.run("send-welcome-sms", async () => {
      const tenant = await loadTenantContext(db, tenantId);
      const inHours = isWithinBusinessHours(new Date(), tenant.settings.business_hours);
      const templateKey = inHours ? "welcome_in_hours" : "welcome_after_hours";
      const result = await sendSms(db, {
        tenantId,
        leadId,
        purpose: "automated",
        templateKey,
        body: renderTemplate(getTemplate(tenant.settings.templates, templateKey), {
          first_name: ctx.firstName,
        }),
        dedupKey: `cadence:welcome_sms:${leadId}:1`,
      });
      await db.from("scheduled_jobs").upsert(
        {
          tenant_id: tenantId,
          lead_id: leadId,
          kind: "cadence_sms",
          step_key: "welcome_sms",
          cycle: 1,
          run_at: new Date().toISOString(),
          status:
            result.status === "sent" || result.status === "duplicate"
              ? "done"
              : result.status === "blocked"
                ? "skipped"
                : "failed",
          skip_reason: result.status === "blocked" ? result.reason : null,
        },
        { onConflict: "tenant_id,lead_id,step_key,cycle" },
      );
      return result;
    });

    return { welcome: welcome.status, inBusinessHours: ctx.inBusinessHours };
  },
);
