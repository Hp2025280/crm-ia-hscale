import "server-only";

import {
  buildIngestRequest,
  type ConversionEvent,
  ingestEvents,
  MAX_EVENTS_PER_REQUEST,
  type ServiceAccount,
} from "@/lib/ads/data-manager";
import { parseGoogleAdsSettings } from "@/lib/ads/settings";
import type { Db } from "@/lib/db/admin";
import { recordIntegrationError } from "@/lib/leads/records";

/**
 * Sends queued ad_conversion_uploads to Google Ads. Each (lead, conversion) row is sent at most
 * once (transactionId = "<leadId>:<conversion>" also dedups on Google's side).
 *
 * Rows wait in "pending" while the tenant has no customer id / conversion action id, so they go
 * out once it is configured (Google accepts clicks up to 90 days old).
 */

export const MAX_ATTEMPTS = 5;
const CLICK_MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;
const CONVERSIONS = ["qualified", "appointment_confirmed", "won"] as const;

type Summary = { sent: number; skipped: number; failed: number; waiting: number };

type Upload = {
  id: string;
  tenant_id: string;
  lead_id: string;
  conversion: string;
  occurred_at: string;
  value_cents: number | null;
  attempts: number;
};

export async function uploadPendingConversions(
  db: Db,
  account: ServiceAccount,
  options: { validateOnly?: boolean } = {},
): Promise<Summary> {
  const summary: Summary = { sent: 0, skipped: 0, failed: 0, waiting: 0 };

  const pending = await db
    .from("ad_conversion_uploads")
    .select("id, tenant_id, lead_id, conversion, occurred_at, value_cents, attempts")
    .eq("status", "pending")
    .lt("attempts", MAX_ATTEMPTS)
    .order("created_at")
    .limit(MAX_EVENTS_PER_REQUEST);
  if (pending.error) throw pending.error;

  const byTenant = new Map<string, Upload[]>();
  for (const row of pending.data) {
    byTenant.set(row.tenant_id, [...(byTenant.get(row.tenant_id) ?? []), row]);
  }

  for (const [tenantId, uploads] of byTenant) {
    const settings = await db
      .from("tenant_settings")
      .select("google_ads")
      .eq("tenant_id", tenantId)
      .single();
    if (settings.error) throw settings.error;
    const ads = parseGoogleAdsSettings(settings.data.google_ads);
    if (!ads?.customer_id) {
      summary.waiting += uploads.length;
      continue;
    }

    const leadIds = [...new Set(uploads.map((u) => u.lead_id))];
    const [leads, attributions] = await Promise.all([
      db.from("leads").select("id, phone, email").eq("tenant_id", tenantId).in("id", leadIds),
      db
        .from("lead_attributions")
        .select("lead_id, gclid, gbraid, wbraid, created_at")
        .eq("tenant_id", tenantId)
        .in("lead_id", leadIds)
        .or("gclid.not.is.null,gbraid.not.is.null,wbraid.not.is.null")
        .order("created_at"),
    ]);
    if (leads.error) throw leads.error;
    if (attributions.error) throw attributions.error;
    const leadById = new Map(leads.data.map((l) => [l.id, l]));
    // Last click wins: later rows overwrite earlier ones.
    const clickByLead = new Map(attributions.data.map((a) => [a.lead_id, a]));

    for (const conversion of CONVERSIONS) {
      const group = uploads.filter((u) => u.conversion === conversion);
      if (group.length === 0) continue;
      const actionId = ads.conversion_actions[conversion];
      if (!actionId) {
        summary.waiting += group.length;
        continue;
      }

      const ready: { upload: Upload; event: ConversionEvent }[] = [];
      for (const upload of group) {
        const lead = leadById.get(upload.lead_id);
        const click = clickByLead.get(upload.lead_id);
        const reason = !lead
          ? "lead_not_found"
          : !click
            ? "no_click_id"
            : new Date(upload.occurred_at).getTime() - new Date(click.created_at).getTime() >
                CLICK_MAX_AGE_MS
              ? "click_too_old"
              : null;
        if (reason || !lead || !click) {
          await markUpload(db, upload, { status: "skipped", last_error: reason });
          summary.skipped += 1;
          continue;
        }
        ready.push({
          upload,
          event: {
            transactionId: `${upload.lead_id}:${conversion}`,
            occurredAt: upload.occurred_at,
            click,
            valueCents: upload.value_cents,
            phoneE164: lead.phone,
            email: lead.email,
          },
        });
      }
      if (ready.length === 0) continue;

      const request = buildIngestRequest(
        {
          customerId: ads.customer_id,
          loginCustomerId: ads.login_customer_id,
          conversionActionId: actionId,
        },
        ready.map((r) => r.event),
        options.validateOnly,
      );
      try {
        const requestId = await ingestEvents(account, request);
        for (const { upload } of ready) {
          await markUpload(db, upload, {
            // validateOnly records nothing at Google: keep the row queued for the real send.
            status: options.validateOnly ? "pending" : "sent",
            request_id: requestId || null,
            sent_at: options.validateOnly ? null : new Date().toISOString(),
            last_error: options.validateOnly ? "validated_only" : null,
            countAttempt: !options.validateOnly,
          });
        }
        summary.sent += options.validateOnly ? 0 : ready.length;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        for (const { upload } of ready) {
          const attempts = upload.attempts + 1;
          await markUpload(db, upload, {
            status: attempts >= MAX_ATTEMPTS ? "failed" : "pending",
            last_error: message.slice(0, 1000),
          });
        }
        summary.failed += ready.length;
        await recordIntegrationError(db, {
          tenantId,
          provider: "google_ads",
          operation: `upload_${conversion}`,
          message: message.slice(0, 1000),
          context: { events: ready.length },
        });
      }
    }
  }
  return summary;
}

async function markUpload(
  db: Db,
  upload: Upload,
  patch: {
    status: "pending" | "sent" | "failed" | "skipped";
    last_error?: string | null;
    request_id?: string | null;
    sent_at?: string | null;
    countAttempt?: boolean;
  },
) {
  const { countAttempt = true, ...values } = patch;
  const { error } = await db
    .from("ad_conversion_uploads")
    .update({ ...values, attempts: upload.attempts + (countAttempt ? 1 : 0) })
    .eq("tenant_id", upload.tenant_id)
    .eq("id", upload.id);
  if (error) throw error;
}
