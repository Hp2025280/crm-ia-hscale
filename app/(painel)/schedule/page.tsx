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
  formatDay,
  formatPhone,
  formatTime,
  label,
  leadName,
  todayIn,
  zonedTimeToUtc,
} from "@/lib/panel/format";
import { getPanelContext } from "@/lib/panel/session";
import { ConfirmVisitForm } from "./confirm-visit-form";
import { VisitActions } from "./visit-actions";

export const metadata = { title: "Schedule — H SCALE" };

export default function SchedulePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Schedule />
    </Suspense>
  );
}

const LEAD = "id, first_name, last_name, phone, address_line1, city, zip, urgency, service_type";

async function Schedule() {
  const ctx = await getPanelContext();
  const { locale, t } = await getDictionary();
  const tz = ctx.tenant.timezone;
  const today = todayIn(tz);
  const startOfToday = zonedTimeToUtc(today, "00:00", tz).toISOString();

  const [requests, confirmed] = await Promise.all([
    ctx.db
      .from("appointment_requests")
      .select(
        `id, status, service_type, preferred_date, preferred_period, preferred_notes, created_at, leads (${LEAD})`,
      )
      .eq("tenant_id", ctx.tenantId)
      .in("status", ["requested", "change_requested"])
      .order("created_at"),
    ctx.db
      .from("appointment_requests")
      .select(`id, confirmed_start, confirmed_end, technician_name, leads (${LEAD})`)
      .eq("tenant_id", ctx.tenantId)
      .eq("status", "confirmed")
      .gte("confirmed_start", startOfToday)
      .order("confirmed_start")
      .limit(100),
  ]);
  if (requests.error) throw requests.error;
  if (confirmed.error) throw confirmed.error;

  // Confirmed visits grouped by local day.
  const byDay = new Map<string, NonNullable<typeof confirmed.data>>();
  for (const visit of confirmed.data ?? []) {
    const day = todayIn(tz, new Date(visit.confirmed_start!));
    byDay.set(day, [...(byDay.get(day) ?? []), visit]);
  }

  return (
    <>
      <PageHeader title={t.schedule.title} />
      <div className="grid gap-5 xl:grid-cols-2">
        <Section title={t.schedule.requests} count={requests.data?.length}>
          {!requests.data?.length ? (
            <Empty>{t.schedule.noRequests}</Empty>
          ) : (
            <ul className="space-y-4">
              {requests.data.map((r) =>
                r.leads ? (
                  <li key={r.id} className="rounded-lg border border-border p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/leads/${r.leads.id}`} className="font-medium hover:text-brand">
                        {leadName(r.leads)}
                      </Link>
                      <span className="text-sm text-muted-foreground">
                        {formatPhone(r.leads.phone)}
                      </span>
                      <Badge tone={r.status === "change_requested" ? "warm" : "hot"}>
                        {label(t.schedule.status, r.status)}
                      </Badge>
                      {r.leads.urgency !== "unknown" && r.leads.urgency !== "normal" && (
                        <Badge tone={URGENCY_TONE[r.leads.urgency]}>
                          {label(t.urgency, r.leads.urgency)}
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {label(t.service, r.service_type)}
                      {r.leads.address_line1
                        ? ` · ${[r.leads.address_line1, r.leads.city, r.leads.zip].filter(Boolean).join(", ")}`
                        : ""}
                    </p>
                    <p className="mt-1 text-sm">
                      <span className="text-muted-foreground">{t.schedule.preferred}:</span>{" "}
                      <span className="font-medium">
                        {r.preferred_date ? formatDay(r.preferred_date, locale) : ""}{" "}
                        {label(t.schedule.period, r.preferred_period)}
                      </span>
                      {r.preferred_notes ? ` — ${r.preferred_notes}` : ""}
                    </p>
                    <ConfirmVisitForm
                      appointmentId={r.id}
                      defaultDate={
                        r.preferred_date && r.preferred_date >= today ? r.preferred_date : today
                      }
                      defaultStart={r.preferred_period === "afternoon" ? "13:00" : "09:00"}
                      defaultEnd={r.preferred_period === "afternoon" ? "15:00" : "11:00"}
                    />
                  </li>
                ) : null,
              )}
            </ul>
          )}
        </Section>

        <Section title={t.schedule.upcoming} count={confirmed.data?.length}>
          {byDay.size === 0 ? (
            <Empty>{t.schedule.noUpcoming}</Empty>
          ) : (
            <div className="space-y-5">
              {[...byDay.entries()].map(([day, visits]) => (
                <div key={day}>
                  <h3 className="mb-2 text-xs font-semibold text-muted-foreground uppercase">
                    {formatDay(day, locale)}
                  </h3>
                  <ul className="divide-y divide-border rounded-lg border border-border">
                    {visits.map((v) =>
                      v.leads ? (
                        <li key={v.id} className="flex flex-wrap items-center gap-3 p-3 text-sm">
                          <span className="w-32 font-semibold text-brand">
                            {formatTime(v.confirmed_start!, tz, locale)}–
                            {formatTime(v.confirmed_end!, tz, locale)}
                          </span>
                          <div className="min-w-0 flex-1">
                            <Link
                              href={`/leads/${v.leads.id}`}
                              className="font-medium hover:text-brand"
                            >
                              {leadName(v.leads)}
                            </Link>
                            <p className="truncate text-xs text-muted-foreground">
                              {[v.leads.address_line1, v.leads.city].filter(Boolean).join(", ")}
                              {v.technician_name ? ` · ${v.technician_name}` : ""}
                            </p>
                          </div>
                          <VisitActions appointmentId={v.id} />
                        </li>
                      ) : null,
                    )}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </Section>
      </div>
    </>
  );
}
