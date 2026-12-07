import Link from "next/link";
import { Suspense } from "react";
import {
  Badge,
  Empty,
  PageHeader,
  PageSkeleton,
  Section,
  URGENCY_TONE,
} from "@/components/panel/ui";
import { getDictionary } from "@/lib/i18n/server";
import {
  formatDateTime,
  formatDay,
  formatPhone,
  label,
  leadName,
  timeAgo,
  todayIn,
  zonedTimeToUtc,
} from "@/lib/panel/format";
import { getPanelContext } from "@/lib/panel/session";
import { AlertRow } from "./alert-row";
import { CallTaskRow } from "./call-task-row";

export const metadata = { title: "My Day — H SCALE" };

export default function TodayPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Today />
    </Suspense>
  );
}

const LEAD_FIELDS = "id, first_name, last_name, phone, service_type, urgency";

async function Today() {
  const ctx = await getPanelContext();
  const { locale, t } = await getDictionary();
  const tz = ctx.tenant.timezone;
  const now = new Date();
  const endOfToday = zonedTimeToUtc(todayIn(tz, now), "23:59", tz).toISOString();

  const [calls, alerts, handoffs, requests] = await Promise.all([
    ctx.db
      .from("call_tasks")
      .select(`id, kind, due_at, status, notes, leads (${LEAD_FIELDS})`)
      .eq("tenant_id", ctx.tenantId)
      .in("status", ["pending", "in_progress"])
      .lte("due_at", endOfToday)
      .order("due_at")
      .limit(100),
    ctx.db
      .from("staff_alerts")
      .select("id, kind, title, body, created_at, lead_id")
      .eq("tenant_id", ctx.tenantId)
      .is("acknowledged_at", null)
      .order("created_at", { ascending: false })
      .limit(50),
    ctx.db
      .from("handoffs")
      .select(`id, reason, summary, created_at, leads (${LEAD_FIELDS})`)
      .eq("tenant_id", ctx.tenantId)
      .is("resolved_at", null)
      .order("created_at")
      .limit(50),
    ctx.db
      .from("appointment_requests")
      .select(`id, status, preferred_date, preferred_period, leads (${LEAD_FIELDS})`)
      .eq("tenant_id", ctx.tenantId)
      .in("status", ["requested", "change_requested"])
      .order("created_at")
      .limit(50),
  ]);
  for (const r of [calls, alerts, handoffs, requests]) if (r.error) throw r.error;

  const callRows = calls.data ?? [];
  const alertRows = alerts.data ?? [];
  const handoffRows = handoffs.data ?? [];
  const requestRows = requests.data ?? [];

  return (
    <>
      <PageHeader title={t.today.title}>
        <p className="text-sm text-muted-foreground">
          {new Intl.DateTimeFormat(locale === "pt" ? "pt-BR" : "en-US", {
            timeZone: tz,
            weekday: "long",
            month: "long",
            day: "numeric",
          }).format(now)}
        </p>
      </PageHeader>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-5">
          <Section title={t.today.calls} count={callRows.length}>
            {callRows.length === 0 ? (
              <Empty>{t.today.noCalls}</Empty>
            ) : (
              <ul className="divide-y divide-border">
                {callRows.map((task) =>
                  task.leads ? (
                    <CallTaskRow
                      key={task.id}
                      taskId={task.id}
                      status={task.status}
                      leadId={task.leads.id}
                      name={leadName(task.leads)}
                      phone={task.leads.phone}
                      phoneLabel={formatPhone(task.leads.phone)}
                      kindLabel={label(t.callKind, task.kind)}
                      serviceLabel={label(t.service, task.leads.service_type)}
                      urgency={task.leads.urgency}
                      urgencyLabel={label(t.urgency, task.leads.urgency)}
                      dueLabel={formatDateTime(task.due_at, tz, locale)}
                      overdue={new Date(task.due_at) < now}
                    />
                  ) : null,
                )}
              </ul>
            )}
          </Section>

          <Section title={t.today.handoffs} count={handoffRows.length}>
            {handoffRows.length === 0 ? (
              <Empty>{t.today.noHandoffs}</Empty>
            ) : (
              <ul className="divide-y divide-border">
                {handoffRows.map((h) =>
                  h.leads ? (
                    <li key={h.id} className="py-3">
                      <Link href={`/leads/${h.leads.id}`} className="group block">
                        <div className="flex items-center gap-2">
                          <span className="font-medium group-hover:text-brand">
                            {leadName(h.leads)}
                          </span>
                          <Badge tone={h.reason === "emergency" ? "bad" : "brand"}>
                            {label(t.handoffReason, h.reason)}
                          </Badge>
                          <span className="ml-auto text-xs text-muted-foreground">
                            {timeAgo(h.created_at, t, now)}
                          </span>
                        </div>
                        {h.summary && (
                          <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                            {h.summary}
                          </p>
                        )}
                      </Link>
                    </li>
                  ) : null,
                )}
              </ul>
            )}
          </Section>
        </div>

        <div className="space-y-5">
          <Section title={t.today.alerts} count={alertRows.length}>
            {alertRows.length === 0 ? (
              <Empty>{t.today.noAlerts}</Empty>
            ) : (
              <ul className="divide-y divide-border">
                {alertRows.map((a) => (
                  <AlertRow
                    key={a.id}
                    alertId={a.id}
                    title={a.title}
                    body={a.body}
                    emergency={a.kind === "emergency"}
                    leadId={a.lead_id}
                    ago={timeAgo(a.created_at, t, now)}
                  />
                ))}
              </ul>
            )}
          </Section>

          <Section
            title={t.today.requests}
            count={requestRows.length}
            action={
              <Link href="/schedule" className="text-sm font-medium text-brand hover:underline">
                {t.nav.schedule} →
              </Link>
            }
          >
            {requestRows.length === 0 ? (
              <Empty>{t.today.noRequests}</Empty>
            ) : (
              <ul className="divide-y divide-border">
                {requestRows.map((r) =>
                  r.leads ? (
                    <li key={r.id} className="flex items-center gap-2 py-3 text-sm">
                      <Link href={`/leads/${r.leads.id}`} className="font-medium hover:text-brand">
                        {leadName(r.leads)}
                      </Link>
                      {r.leads.urgency !== "unknown" && r.leads.urgency !== "normal" && (
                        <Badge tone={URGENCY_TONE[r.leads.urgency]}>
                          {label(t.urgency, r.leads.urgency)}
                        </Badge>
                      )}
                      <span className="ml-auto text-muted-foreground">
                        {r.preferred_date ? formatDay(r.preferred_date, locale) : ""}{" "}
                        {label(t.schedule.period, r.preferred_period)}
                      </span>
                    </li>
                  ) : null,
                )}
              </ul>
            )}
          </Section>
        </div>
      </div>
    </>
  );
}
