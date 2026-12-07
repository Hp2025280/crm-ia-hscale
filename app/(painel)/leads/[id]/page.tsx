import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import {
  Badge,
  Empty,
  PageSkeleton,
  Section,
  STAGE_TONE,
  type Tone,
  URGENCY_TONE,
} from "@/components/panel/ui";
import { getDictionary } from "@/lib/i18n/server";
import {
  formatDateTime,
  formatDay,
  formatMoney,
  formatPhone,
  label,
  leadName,
} from "@/lib/panel/format";
import { getPanelContext } from "@/lib/panel/session";
import { ConversationPanel } from "./conversation-panel";
import { LeadForm } from "./lead-form";

export const metadata = { title: "Lead — Plenum" };

const UPLOAD_TONE: Record<string, Tone> = {
  sent: "good",
  failed: "bad",
  pending: "brand",
  skipped: "neutral",
};

export default function LeadPage({ params }: PageProps<"/leads/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Lead params={params} />
    </Suspense>
  );
}

async function Lead({ params }: { params: PageProps<"/leads/[id]">["params"] }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const ctx = await getPanelContext();
  const { locale, t } = await getDictionary();
  const tz = ctx.tenant.timezone;

  const { data: lead, error } = await ctx.db
    .from("leads")
    .select("*")
    .eq("tenant_id", ctx.tenantId)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!lead) notFound();

  const [
    conversation,
    messages,
    handoffs,
    events,
    calls,
    consents,
    optOut,
    visits,
    source,
    attributions,
    uploads,
  ] = await Promise.all([
      ctx.db
        .from("conversations")
        .select("id, state")
        .eq("tenant_id", ctx.tenantId)
        .eq("lead_id", id)
        .maybeSingle(),
      ctx.db
        .from("messages")
        .select("id, direction, sender_type, body, status, blocked_reason, created_at")
        .eq("tenant_id", ctx.tenantId)
        .eq("lead_id", id)
        .order("created_at", { ascending: false })
        .limit(300),
      ctx.db
        .from("handoffs")
        .select("id, reason, summary, created_at")
        .eq("tenant_id", ctx.tenantId)
        .eq("lead_id", id)
        .is("resolved_at", null)
        .order("created_at"),
      ctx.db
        .from("pipeline_events")
        .select("id, type, from_value, to_value, actor_type, created_at")
        .eq("tenant_id", ctx.tenantId)
        .eq("lead_id", id)
        .order("created_at", { ascending: false })
        .limit(100),
      ctx.db
        .from("call_tasks")
        .select("id, kind, status, due_at, outcome, ended_at")
        .eq("tenant_id", ctx.tenantId)
        .eq("lead_id", id)
        .order("due_at", { ascending: false })
        .limit(30),
      ctx.db
        .from("consents")
        .select("id, channels, consent_text_version, captured_at, page_url")
        .eq("tenant_id", ctx.tenantId)
        .eq("lead_id", id)
        .order("captured_at", { ascending: false }),
      ctx.db
        .from("opt_outs")
        .select("id")
        .eq("tenant_id", ctx.tenantId)
        .eq("phone", lead.phone)
        .eq("channel", "sms")
        .is("revoked_at", null)
        .limit(1),
      ctx.db
        .from("appointment_requests")
        .select("id, status, preferred_date, preferred_period, confirmed_start, technician_name")
        .eq("tenant_id", ctx.tenantId)
        .eq("lead_id", id)
        .order("created_at", { ascending: false })
        .limit(5),
      ctx.db
        .from("lead_sources")
        .select("name")
        .eq("tenant_id", ctx.tenantId)
        .eq("id", lead.source_id ?? "00000000-0000-0000-0000-000000000000")
        .maybeSingle(),
      ctx.db
        .from("lead_attributions")
        .select(
          "id, gclid, gbraid, wbraid, utm_source, utm_medium, utm_campaign, utm_term, landing_url, referrer, created_at",
        )
        .eq("tenant_id", ctx.tenantId)
        .eq("lead_id", id)
        .order("created_at", { ascending: false })
        .limit(5),
      ctx.db
        .from("ad_conversion_uploads")
        .select("id, conversion, status, value_cents, sent_at, last_error")
        .eq("tenant_id", ctx.tenantId)
        .eq("lead_id", id)
        .order("occurred_at"),
    ]);
  for (const r of [
    conversation,
    messages,
    handoffs,
    events,
    calls,
    consents,
    optOut,
    visits,
    source,
    attributions,
    uploads,
  ]) {
    if (r.error) throw r.error;
  }

  const optedOut = (optOut.data?.length ?? 0) > 0 || conversation.data?.state === "opted_out";
  const answers = Object.entries(
    (lead.qualification as { answers?: Record<string, unknown> } | null)?.answers ?? {},
  );

  return (
    <>
      <Link
        href="/leads"
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-brand"
      >
        <ArrowLeft className="size-4" />
        {t.lead.back}
      </Link>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="font-heading text-2xl font-bold tracking-tight">
          {leadName(lead, t.leads.noName)}
        </h1>
        <a href={`tel:${lead.phone}`} className="text-muted-foreground hover:text-brand">
          {formatPhone(lead.phone)}
        </a>
        <Badge tone={STAGE_TONE[lead.stage]}>{label(t.stage, lead.stage)}</Badge>
        {lead.urgency !== "unknown" && (
          <Badge tone={URGENCY_TONE[lead.urgency]}>{label(t.urgency, lead.urgency)}</Badge>
        )}
      </div>

      {optedOut && (
        <p className="mb-5 rounded-lg border border-bad/30 bg-bad/5 px-4 py-3 text-sm font-medium text-bad">
          {t.lead.optedOut}
        </p>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-5">
          <ConversationPanel
            leadId={lead.id}
            state={conversation.data?.state ?? "ai_active"}
            optedOut={optedOut}
            handoffs={(handoffs.data ?? []).map((h) => ({
              id: h.id,
              reason: label(t.handoffReason, h.reason),
              emergency: h.reason === "emergency",
              summary: h.summary,
              at: formatDateTime(h.created_at, tz, locale),
            }))}
            messages={(messages.data ?? []).reverse().map((m) => ({
              id: m.id,
              direction: m.direction,
              senderType: m.sender_type,
              body: m.body,
              status: m.status,
              blockedReason: m.blocked_reason,
              at: formatDateTime(m.created_at, tz, locale),
            }))}
          />

          <Section title={t.lead.history}>
            {!events.data?.length ? (
              <Empty>{t.lead.noHistory}</Empty>
            ) : (
              <ol className="space-y-3">
                {events.data.map((e) => (
                  <li key={e.id} className="flex gap-3 text-sm">
                    <span className="mt-1.5 size-2 shrink-0 rounded-full bg-brand" />
                    <div className="min-w-0 flex-1">
                      <p>
                        <span className="font-medium">{label(t.event, e.type)}</span>
                        {describeChange(e, t)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {label(t.actor, e.actor_type)} · {formatDateTime(e.created_at, tz, locale)}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Section>
        </div>

        <div className="space-y-5">
          <Section title={t.lead.details}>
            <LeadForm
              leadId={lead.id}
              values={{
                first_name: lead.first_name ?? "",
                last_name: lead.last_name ?? "",
                email: lead.email ?? "",
                address_line1: lead.address_line1 ?? "",
                address_line2: lead.address_line2 ?? "",
                city: lead.city ?? "",
                state: lead.state ?? "",
                zip: lead.zip ?? "",
                service_type: lead.service_type,
                urgency: lead.urgency,
                property_type: lead.property_type,
                stage: lead.stage,
                lost_reason: lead.lost_reason ?? "",
                notes: lead.notes,
                deal_value:
                  lead.deal_value_cents === null ? "" : (lead.deal_value_cents / 100).toFixed(2),
              }}
            />
          </Section>

          <Section title={t.lead.origin}>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">{t.lead.source}</dt>
                <dd className="font-medium">{source.data?.name ?? "—"}</dd>
              </div>
              {attributions.data?.map((a) => (
                <div key={a.id} className="border-t border-border pt-2">
                  <dt className="text-xs text-muted-foreground">
                    {formatDateTime(a.created_at, tz, locale)}
                  </dt>
                  <dd className="font-medium">
                    {[a.utm_source, a.utm_medium].filter(Boolean).join(" / ") || t.lead.direct}
                    {a.utm_campaign && <> · {a.utm_campaign}</>}
                    {a.utm_term && <span className="text-muted-foreground"> · {a.utm_term}</span>}
                  </dd>
                  <dd className="text-xs text-muted-foreground">
                    {a.gclid || a.gbraid || a.wbraid ? t.lead.adClick : t.lead.noAdClick}
                    {a.landing_url && <span className="break-all"> · {a.landing_url}</span>}
                  </dd>
                </div>
              ))}
              {(uploads.data?.length ?? 0) > 0 && (
                <div className="border-t border-border pt-2">
                  <dt className="mb-1 text-xs text-muted-foreground">{t.lead.adsConversions}</dt>
                  {uploads.data!.map((u) => (
                    <dd key={u.id} className="flex items-center gap-2">
                      <span>{label(t.conversion, u.conversion)}</span>
                      {u.value_cents !== null && (
                        <span className="text-muted-foreground">
                          {formatMoney(u.value_cents, locale)}
                        </span>
                      )}
                      <Badge tone={UPLOAD_TONE[u.status] ?? "neutral"}>
                        {label(t.uploadStatus, u.status)}
                      </Badge>
                    </dd>
                  ))}
                </div>
              )}
            </dl>
          </Section>

          <Section title={t.lead.qualification}>
            {answers.length === 0 ? (
              <Empty>{t.lead.noAnswers}</Empty>
            ) : (
              <dl className="space-y-2 text-sm">
                {answers.map(([question, answer]) => (
                  <div key={question}>
                    <dt className="text-muted-foreground">{question}</dt>
                    <dd className="font-medium">{String(answer)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </Section>

          {(visits.data?.length ?? 0) > 0 && (
            <Section title={t.nav.schedule}>
              <ul className="space-y-2 text-sm">
                {visits.data!.map((v) => (
                  <li key={v.id} className="flex items-center gap-2">
                    <Badge tone={v.status === "confirmed" ? "good" : "hot"}>
                      {label(t.schedule.status, v.status)}
                    </Badge>
                    <span>
                      {v.confirmed_start
                        ? formatDateTime(v.confirmed_start, tz, locale)
                        : `${v.preferred_date ? formatDay(v.preferred_date, locale) : ""} ${label(t.schedule.period, v.preferred_period)}`}
                    </span>
                    {v.technician_name && (
                      <span className="text-muted-foreground">· {v.technician_name}</span>
                    )}
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {(calls.data?.length ?? 0) > 0 && (
            <Section title={t.today.calls}>
              <ul className="space-y-2 text-sm">
                {calls.data!.map((c) => (
                  <li key={c.id} className="flex items-center gap-2">
                    <span className="font-medium">{label(t.callKind, c.kind)}</span>
                    <span className="text-muted-foreground">
                      {formatDateTime(c.ended_at ?? c.due_at, tz, locale)}
                    </span>
                    {c.outcome ? (
                      <Badge tone="neutral">{label(t.outcome, c.outcome)}</Badge>
                    ) : (
                      c.status !== "cancelled" && <Badge tone="brand">{t.today.due}</Badge>
                    )}
                  </li>
                ))}
              </ul>
            </Section>
          )}

          <Section title={t.lead.consent}>
            {!consents.data?.length ? (
              <Empty>{t.lead.noConsent}</Empty>
            ) : (
              <ul className="space-y-2 text-sm">
                {consents.data.map((c) => (
                  <li key={c.id}>
                    <p className="font-medium">
                      {c.channels.join(" + ").toUpperCase()} · {c.consent_text_version}
                    </p>
                    <p className="text-xs break-all text-muted-foreground">
                      {formatDateTime(c.captured_at, tz, locale)}
                      {c.page_url ? ` · ${c.page_url}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      </div>
    </>
  );
}

function describeChange(
  e: { type: string; from_value: string | null; to_value: string | null },
  t: Awaited<ReturnType<typeof getDictionary>>["t"],
): string {
  if (!e.to_value) return "";
  const map: Record<string, string> =
    e.type === "stage_changed"
      ? t.stage
      : e.type === "conversation_state_changed"
        ? t.conversationState
        : e.type === "call_completed"
          ? t.outcome
          : e.type === "appointment_status_changed"
            ? t.schedule.status
            : {};
  const to = map[e.to_value] ?? e.to_value;
  const from = e.from_value ? (map[e.from_value] ?? e.from_value) : null;
  return from ? `: ${from} → ${to}` : `: ${to}`;
}
