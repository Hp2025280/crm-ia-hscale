import Link from "next/link";
import { Suspense } from "react";
import { Icon } from "@/components/plenum/icon";
import { ViewLoading } from "@/components/plenum/splash";
import { money, PageHead, Pill, Sect, EmptyLine } from "@/components/plenum/ui";
import { getDictionary } from "@/lib/i18n/server";
import {
  formatDateTime,
  formatDay,
  formatPhone,
  formatTime,
  label,
  leadName,
  timeAgo,
  todayIn,
  zonedTimeToUtc,
} from "@/lib/panel/format";
import { getPanelContext } from "@/lib/panel/session";
import { AddTaskButton, AlertRow, CallRow, TaskRow } from "./my-day";

export const metadata = { title: "My Day — Plenum" };

export default function MyDayPage() {
  return (
    <Suspense fallback={<ViewLoading />}>
      <MyDay />
    </Suspense>
  );
}

const LEAD_FIELDS = "id, first_name, last_name, phone, service_type, urgency";
const MONEY_STAGES = ["estimate", "recovery", "new", "appointment_requested"] as const;

function hourIn(timeZone: string, now: Date): number {
  return Number(
    new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", hourCycle: "h23" }).format(now),
  );
}

async function MyDay() {
  const ctx = await getPanelContext();
  const { locale, t } = await getDictionary();
  const p = t.pl.myday;
  const tz = ctx.tenant.timezone;
  const now = new Date();
  const today = todayIn(tz, now);
  const startOfToday = zonedTimeToUtc(today, "00:00", tz).toISOString();
  const endOfToday = zonedTimeToUtc(today, "23:59", tz).toISOString();
  const techOnly = ctx.role === "tech";

  const [calls, alerts, handoffs, requests, visits, newLeads, pipeline, tasks, members, recent] =
    await Promise.all([
      ctx.db
        .from("call_tasks")
        .select(`id, kind, due_at, status, leads (${LEAD_FIELDS})`)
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
        .select(`id, preferred_date, preferred_period, leads (${LEAD_FIELDS})`)
        .eq("tenant_id", ctx.tenantId)
        .in("status", ["requested", "change_requested"])
        .order("created_at")
        .limit(50),
      ctx.db
        .from("appointment_requests")
        .select(
          `id, confirmed_start, technician_name, service_type, leads (${LEAD_FIELDS}, address_line1, city)`,
        )
        .eq("tenant_id", ctx.tenantId)
        .eq("status", "confirmed")
        .gte("confirmed_start", startOfToday)
        .lte("confirmed_start", endOfToday)
        .order("confirmed_start"),
      ctx.db
        .from("leads")
        .select(`${LEAD_FIELDS}, created_at, deal_value_cents, lead_sources (name)`)
        .eq("tenant_id", ctx.tenantId)
        .eq("stage", "new")
        .order("created_at", { ascending: false })
        .limit(20),
      ctx.db
        .from("leads")
        .select("stage, deal_value_cents")
        .eq("tenant_id", ctx.tenantId)
        .in("stage", [...MONEY_STAGES])
        .limit(5000),
      ctx.db
        .from("tasks")
        .select(
          "id, title, due_at, lead_id, assigned_user_id, leads (first_name, last_name, phone)",
        )
        .eq("tenant_id", ctx.tenantId)
        .is("done_at", null)
        .order("due_at")
        .limit(100),
      ctx.db
        .from("memberships")
        .select("user_id, display_name")
        .eq("tenant_id", ctx.tenantId)
        .order("display_name"),
      ctx.db
        .from("leads")
        .select("id, first_name, last_name, phone")
        .eq("tenant_id", ctx.tenantId)
        .order("created_at", { ascending: false })
        .limit(100),
    ]);
  for (const r of [
    calls,
    alerts,
    handoffs,
    requests,
    visits,
    newLeads,
    pipeline,
    tasks,
    members,
    recent,
  ]) {
    if (r.error) throw r.error;
  }

  const callRows = calls.data ?? [];
  const taskRows = (tasks.data ?? []).filter(
    (task) => !techOnly || task.assigned_user_id === ctx.userId,
  );
  const memberName = new Map((members.data ?? []).map((m) => [m.user_id, m.display_name]));
  const overdue =
    callRows.filter((c) => new Date(c.due_at) < now).length +
    taskRows.filter((task) => new Date(task.due_at) < now).length;

  const sums = Object.fromEntries(
    MONEY_STAGES.map((s) => {
      const list = (pipeline.data ?? []).filter((l) => l.stage === s);
      return [
        s,
        { n: list.length, cents: list.reduce((a, l) => a + (l.deal_value_cents ?? 0), 0) },
      ];
    }),
  ) as Record<(typeof MONEY_STAGES)[number], { n: number; cents: number }>;
  const totalCents = MONEY_STAGES.reduce((a, s) => a + sums[s].cents, 0);

  const hour = hourIn(tz, now);
  const greeting =
    hour < 12 ? p.greeting.morning : hour < 18 ? p.greeting.afternoon : p.greeting.evening;
  const dateLabel = new Intl.DateTimeFormat(locale === "pt" ? "pt-BR" : "en-US", {
    timeZone: tz,
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(now);

  return (
    <>
      <PageHead eyebrow={dateLabel} title={t.pl.nav.myday}>
        <AddTaskButton
          today={today}
          meId={ctx.userId}
          members={(members.data ?? []).map((m) => ({ id: m.user_id, name: m.display_name }))}
          leads={(recent.data ?? []).map((l) => ({ id: l.id, name: leadName(l) }))}
        />
      </PageHead>

      <div className="greet">
        <div>
          <h2>
            {greeting}, {ctx.displayName.split(" ")[0]}
          </h2>
          <p>{p.intro}</p>
        </div>
        <div className="st">
          {!techOnly && (
            <div>
              <b>{sums.new.n}</b>
              <span>{p.stNew}</span>
            </div>
          )}
          <div>
            <b>{callRows.length}</b>
            <span>{p.stCalls}</span>
          </div>
          <div>
            <b>{visits.data?.length ?? 0}</b>
            <span>{p.stVisits}</span>
          </div>
          <div>
            <b>{requests.data?.length ?? 0}</b>
            <span>{p.stRequests}</span>
          </div>
          <div>
            <b style={overdue ? { color: "var(--bad)" } : undefined}>{overdue}</b>
            <span>{p.stOverdue}</span>
          </div>
        </div>
      </div>

      {!techOnly && (
        <div className="money">
          <div className="mo-t">
            <span>{p.money}</span>
            <b>{money(totalCents)}</b>
            <small>{p.moneyHint}</small>
          </div>
          <div className="mo-g">
            <div>
              <b>{money(sums.estimate.cents)}</b>
              <span>{p.moEstimates.replace("{n}", String(sums.estimate.n))}</span>
            </div>
            <div>
              <b>{money(sums.recovery.cents)}</b>
              <span>{p.moRecovery.replace("{n}", String(sums.recovery.n))}</span>
            </div>
            <div>
              <b>{money(sums.new.cents)}</b>
              <span>{p.moNew.replace("{n}", String(sums.new.n))}</span>
            </div>
            <div>
              <b>{money(sums.appointment_requested.cents)}</b>
              <span>{p.moRequested.replace("{n}", String(sums.appointment_requested.n))}</span>
            </div>
          </div>
        </div>
      )}

      <div className="grid g2">
        {!techOnly && (
          <Sect title={p.newLeads} count={newLeads.data?.length ?? 0}>
            {!newLeads.data?.length ? (
              <EmptyLine>{p.noNewLeads}</EmptyLine>
            ) : (
              newLeads.data.map((l) => {
                const minutes = Math.round(
                  (now.getTime() - new Date(l.created_at).getTime()) / 60_000,
                );
                return (
                  <div className="li" key={l.id}>
                    <div className="grow">
                      <b>{leadName(l)}</b>
                      <div className="sm tt">
                        {[
                          label(t.service, l.service_type),
                          l.lead_sources?.name,
                          formatPhone(l.phone),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                    </div>
                    <Pill tone={minutes > 15 ? "bad" : "warn"} icon="clock">
                      {p.waiting.replace("{t}", timeAgo(l.created_at, t, now))}
                    </Pill>
                    <a className="btn sm p" href={`tel:${l.phone}`}>
                      {p.contactNow}
                    </a>
                    <Link className="btn sm" href={`/leads?lead=${l.id}`}>
                      {p.open}
                    </Link>
                  </div>
                );
              })
            )}
          </Sect>
        )}

        <Sect title={p.visitsToday} count={visits.data?.length ?? 0}>
          {!visits.data?.length ? (
            <EmptyLine>{p.noVisits}</EmptyLine>
          ) : (
            visits.data.map((v) =>
              v.leads ? (
                <div className="li" key={v.id}>
                  <div className="grow">
                    <b>
                      {formatTime(v.confirmed_start!, tz, locale)} · {leadName(v.leads)}
                    </b>
                    <div className="sm tt">
                      {[
                        label(t.service, v.service_type),
                        [v.leads.address_line1, v.leads.city].filter(Boolean).join(", "),
                        v.technician_name,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                  </div>
                  <Link className="btn sm" href="/schedule">
                    {p.open}
                  </Link>
                </div>
              ) : null,
            )
          )}
        </Sect>

        {!techOnly && (
          <Sect title={p.calls} count={callRows.length}>
            {callRows.length === 0 ? (
              <EmptyLine>{p.noCalls}</EmptyLine>
            ) : (
              callRows.map((c) =>
                c.leads ? (
                  <CallRow
                    key={c.id}
                    taskId={c.id}
                    status={c.status}
                    leadId={c.leads.id}
                    name={leadName(c.leads)}
                    phone={c.leads.phone}
                    detail={[
                      label(t.service, c.leads.service_type),
                      formatPhone(c.leads.phone),
                    ].join(" · ")}
                    kindLabel={label(t.callKind, c.kind)}
                    dueLabel={formatTime(c.due_at, tz, locale)}
                    overdue={new Date(c.due_at) < now}
                  />
                ) : null,
              )
            )}
          </Sect>
        )}

        {!techOnly && (
          <Sect
            title={p.requests}
            count={requests.data?.length ?? 0}
            action={
              <Link className="btn sm g" href="/schedule">
                {t.pl.nav.agenda}
                <Icon name="r" size={14} />
              </Link>
            }
          >
            {!requests.data?.length ? (
              <EmptyLine>{p.noRequests}</EmptyLine>
            ) : (
              requests.data.map((r) =>
                r.leads ? (
                  <div className="li" key={r.id}>
                    <div className="grow">
                      <b>{leadName(r.leads)}</b>
                      <div className="sm tt">
                        {r.preferred_date ? formatDay(r.preferred_date, locale) : ""}{" "}
                        {label(t.schedule.period, r.preferred_period)} ·{" "}
                        {label(t.service, r.leads.service_type)}
                      </div>
                    </div>
                    <Link className="btn sm p" href={`/schedule?confirm=${r.id}`}>
                      {p.confirm}
                    </Link>
                  </div>
                ) : null,
              )
            )}
          </Sect>
        )}

        {!techOnly && (
          <Sect title={p.handoffs} count={handoffs.data?.length ?? 0}>
            {!handoffs.data?.length ? (
              <EmptyLine>{p.noHandoffs}</EmptyLine>
            ) : (
              handoffs.data.map((h) =>
                h.leads ? (
                  <div className="li" key={h.id}>
                    <div className="grow">
                      <b>{leadName(h.leads)}</b>
                      <div className="sm tt">{h.summary || label(t.handoffReason, h.reason)}</div>
                    </div>
                    <Pill tone={h.reason === "emergency" ? "bad" : "info"}>
                      {label(t.handoffReason, h.reason)}
                    </Pill>
                    <Link className="btn sm p" href={`/messages?lead=${h.leads.id}`}>
                      <Icon name="sms" size={14} />
                      {t.pl.drawer.openConversation}
                    </Link>
                  </div>
                ) : null,
              )
            )}
          </Sect>
        )}

        {!techOnly && (
          <Sect title={p.alerts} count={alerts.data?.length ?? 0}>
            {!alerts.data?.length ? (
              <EmptyLine>{p.noAlerts}</EmptyLine>
            ) : (
              alerts.data.map((a) => (
                <AlertRow
                  key={a.id}
                  alertId={a.id}
                  title={a.title}
                  body={a.body}
                  emergency={a.kind === "emergency"}
                  leadId={a.lead_id}
                  ago={timeAgo(a.created_at, t, now)}
                />
              ))
            )}
          </Sect>
        )}

        <Sect title={p.tasks} count={taskRows.length}>
          {taskRows.length === 0 ? (
            <EmptyLine>{p.noTasks}</EmptyLine>
          ) : (
            taskRows.map((task) => (
              <TaskRow
                key={task.id}
                taskId={task.id}
                title={task.title}
                leadId={task.lead_id}
                leadName={task.leads ? leadName(task.leads) : null}
                dueLabel={formatDateTime(task.due_at, tz, locale)}
                overdue={new Date(task.due_at) < now}
                assignee={
                  task.assigned_user_id
                    ? {
                        id: task.assigned_user_id,
                        name: memberName.get(task.assigned_user_id) ?? "?",
                      }
                    : null
                }
              />
            ))
          )}
        </Sect>
      </div>
    </>
  );
}
