import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { Icon } from "@/components/plenum/icon";
import { ViewLoading } from "@/components/plenum/splash";
import { PageHead, Pill, Sect } from "@/components/plenum/ui";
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
import { CloseButton, DrawerFrame } from "../leads/drawer-parts";
import { ConfirmButton, EventButton, VisitStatusButtons, WeekNav, WhoSelect } from "./agenda-parts";

export const metadata = { title: "Agenda — Plenum" };

export default function AgendaPage({ searchParams }: PageProps<"/schedule">) {
  return (
    <Suspense fallback={<ViewLoading />}>
      <Agenda searchParams={searchParams} />
    </Suspense>
  );
}

const LEAD = "id, first_name, last_name, phone, address_line1, city, zip, urgency, service_type";

function one(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

async function Agenda({ searchParams }: { searchParams: PageProps<"/schedule">["searchParams"] }) {
  const ctx = await getPanelContext();
  const { locale, t } = await getDictionary();
  const tz = ctx.tenant.timezone;
  const params = await searchParams;
  const week = Math.max(-52, Math.min(52, Number.parseInt(one(params.w) || "0", 10) || 0));
  const techOnly = ctx.role === "tech";
  const who = techOnly
    ? ctx.userId
    : z.uuid().safeParse(one(params.who)).success
      ? one(params.who)
      : "";
  const openVisit = z.uuid().safeParse(one(params.visit)).success ? one(params.visit) : null;
  const intl = locale === "pt" ? "pt-BR" : "en-US";

  const today = todayIn(tz);
  const dow = new Date(`${today}T12:00:00Z`).getUTCDay();
  const weekStart = addDays(today, -((dow + 6) % 7) + week * 7);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const from = zonedTimeToUtc(days[0]!, "00:00", tz).toISOString();
  const to = zonedTimeToUtc(days[6]!, "23:59", tz).toISOString();

  let visitsQuery = ctx.db
    .from("appointment_requests")
    .select(
      `id, status, service_type, confirmed_start, technician_name, technician_user_id, leads (${LEAD})`,
    )
    .eq("tenant_id", ctx.tenantId)
    .in("status", ["confirmed", "completed", "no_show"])
    .gte("confirmed_start", from)
    .lte("confirmed_start", to)
    .order("confirmed_start");
  if (who) visitsQuery = visitsQuery.eq("technician_user_id", who);

  const [requests, visits, members] = await Promise.all([
    techOnly
      ? Promise.resolve({ data: [], error: null })
      : ctx.db
          .from("appointment_requests")
          .select(
            `id, status, service_type, preferred_date, preferred_period, preferred_notes, leads (${LEAD})`,
          )
          .eq("tenant_id", ctx.tenantId)
          .in("status", ["requested", "change_requested"])
          .order("created_at"),
    visitsQuery,
    ctx.db
      .from("memberships")
      .select("user_id, display_name, role")
      .eq("tenant_id", ctx.tenantId)
      .order("display_name"),
  ]);
  for (const r of [requests, visits, members]) if (r.error) throw r.error;

  const people = (members.data ?? []).map((m) => ({
    id: m.user_id,
    name: m.display_name,
    role: m.role,
  }));
  // Technicians first in the confirm form; anyone can be assigned.
  const technicians = [
    ...people.filter((m) => m.role === "tech"),
    ...people.filter((m) => m.role !== "tech"),
  ];

  const byDay = new Map<string, NonNullable<typeof visits.data>>();
  for (const v of visits.data ?? []) {
    if (!v.confirmed_start) continue;
    const day = todayIn(tz, new Date(v.confirmed_start));
    byDay.set(day, [...(byDay.get(day) ?? []), v]);
  }

  const range = `${new Intl.DateTimeFormat(intl, { timeZone: "UTC", day: "numeric", month: "short" }).format(new Date(`${days[0]}T12:00:00Z`))} – ${new Intl.DateTimeFormat(intl, { timeZone: "UTC", day: "numeric", month: "short" }).format(new Date(`${days[6]}T12:00:00Z`))}`;
  const tzShort =
    new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "short" })
      .formatToParts(new Date())
      .find((p) => p.type === "timeZoneName")?.value ?? tz;

  const closeHref = (() => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (k !== "visit" && typeof v === "string" && v) sp.set(k, v);
    }
    const qs = sp.toString();
    return qs ? `/schedule?${qs}` : "/schedule";
  })();

  return (
    <>
      <PageHead
        eyebrow={`${t.pl.agenda.eyebrow} · ${ctx.tenant.name}`}
        title={t.pl.nav.agenda}
        sub={t.pl.agenda.sub}
      >
        <Pill icon="clock" title={tz}>
          {tzShort}
        </Pill>
      </PageHead>

      {!techOnly && (requests.data?.length ?? 0) > 0 && (
        <Sect title={t.pl.agenda.requests} count={requests.data!.length}>
          <div className="sm" style={{ marginTop: -8, marginBottom: 8 }}>
            {t.pl.agenda.requestsHint}
          </div>
          {requests.data!.map((r) =>
            r.leads ? (
              <div className="li" key={r.id}>
                <div className="grow">
                  <b>{leadName(r.leads)}</b>
                  <div className="sm tt">
                    {[
                      `${r.preferred_date ? formatDay(r.preferred_date, locale) : ""} ${label(t.schedule.period, r.preferred_period)}`.trim(),
                      label(t.service, r.service_type),
                      [r.leads.address_line1, r.leads.city].filter(Boolean).join(", "),
                      r.preferred_notes,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </div>
                {r.status === "change_requested" && (
                  <Pill tone="warn">{t.schedule.status.change_requested}</Pill>
                )}
                {(r.leads.urgency === "emergency" || r.leads.urgency === "urgent") && (
                  <Pill tone="hot" icon="flame">
                    {label(t.urgency, r.leads.urgency)}
                  </Pill>
                )}
                <Link className="btn sm" href={`/leads?lead=${r.leads.id}`}>
                  {t.pl.agenda.openLead}
                </Link>
                <ConfirmButton
                  appointmentId={r.id}
                  name={leadName(r.leads)}
                  defaultDate={
                    r.preferred_date && r.preferred_date >= today ? r.preferred_date : today
                  }
                  technicians={technicians}
                />
              </div>
            ) : null,
          )}
        </Sect>
      )}

      <div className="tb">
        <WeekNav week={week} />
        <b style={{ font: "600 18px var(--fd)", textTransform: "capitalize" }}>{range}</b>
        <div style={{ flex: 1 }} />
        {!techOnly && (
          <WhoSelect who={who} members={technicians.map(({ id, name }) => ({ id, name }))} />
        )}
        <div className="seg">
          <button type="button" aria-pressed="true">
            {t.pl.agenda.week}
          </button>
        </div>
      </div>

      <div className="cal-w">
        {days.map((day) => {
          const d = new Date(`${day}T12:00:00Z`);
          const list = byDay.get(day) ?? [];
          return (
            <div key={day} className={day === today ? "cal-d today" : "cal-d"}>
              <h5>
                <span>
                  {new Intl.DateTimeFormat(intl, { timeZone: "UTC", weekday: "short" }).format(d)}
                </span>
                <b>{d.getUTCDate()}</b>
              </h5>
              {list.length === 0 && <div className="sm">—</div>}
              {list.map((v) =>
                v.leads ? (
                  <EventButton
                    key={v.id}
                    id={v.id}
                    status={v.status}
                    title={`${formatTime(v.confirmed_start!, tz, locale)} · ${leadName(v.leads)}`}
                    detail={[label(t.service, v.service_type), v.technician_name?.split(" ")[0]]
                      .filter(Boolean)
                      .join(" · ")}
                  />
                ) : null,
              )}
            </div>
          );
        })}
      </div>

      {openVisit && (
        <Suspense fallback={null}>
          <VisitDrawer id={openVisit} closeHref={closeHref} />
        </Suspense>
      )}
    </>
  );
}

async function VisitDrawer({ id, closeHref }: { id: string; closeHref: string }) {
  const ctx = await getPanelContext();
  const { locale, t } = await getDictionary();
  const tz = ctx.tenant.timezone;
  let query = ctx.db
    .from("appointment_requests")
    .select(
      `id, status, service_type, confirmed_start, confirmed_end, technician_name, technician_user_id, preferred_notes, cancel_reason, leads (${LEAD}, deal_value_cents)`,
    )
    .eq("tenant_id", ctx.tenantId)
    .eq("id", id);
  if (ctx.role === "tech") query = query.eq("technician_user_id", ctx.userId);
  const { data: v, error } = await query.maybeSingle();
  if (error) throw error;
  if (!v?.leads || !v.confirmed_start) return null;
  const name = leadName(v.leads);
  const when = new Intl.DateTimeFormat(locale === "pt" ? "pt-BR" : "en-US", {
    timeZone: tz,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(v.confirmed_start));

  return (
    <DrawerFrame closeHref={closeHref} label={name}>
      <div className="hd">
        <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
          <div>
            <h3>{name}</h3>
            <div className="sm" style={{ marginTop: 3 }}>
              {when} · {formatTime(v.confirmed_start, tz, locale)}
              {v.confirmed_end && ` – ${formatTime(v.confirmed_end, tz, locale)}`}
            </div>
          </div>
          <CloseButton closeHref={closeHref} />
        </div>
        <div className="chips" style={{ marginTop: 10 }}>
          <Pill
            tone={v.status === "confirmed" ? "info" : v.status === "completed" ? "good" : "bad"}
          >
            {label(t.schedule.status, v.status)}
          </Pill>
          <Pill>{label(t.service, v.service_type)}</Pill>
        </div>
        {v.status === "confirmed" && (
          <div className="acts" style={{ marginTop: 12 }}>
            <VisitStatusButtons appointmentId={v.id} />
          </div>
        )}
      </div>
      <div className="bd">
        <div className="kv">
          <div>
            <label>{t.pl.agenda.technician}</label>
            {v.technician_name ?? "—"}
          </div>
          <div style={{ gridColumn: "1/-1" }}>
            <label>{t.lead.address}</label>
            {[v.leads.address_line1, v.leads.city, v.leads.zip].filter(Boolean).join(", ") || "—"}
          </div>
        </div>
        <div>
          <h4>{t.pl.agenda.lead}</h4>
          <div className="li">
            <div className="grow">
              <b>{name}</b>
              <div className="sm">
                <a className="tel" href={`tel:${v.leads.phone}`}>
                  <Icon name="phone" size={13} />
                  {formatPhone(v.leads.phone)}
                </a>{" "}
                · {label(t.service, v.leads.service_type)}
              </div>
            </div>
            {ctx.role !== "tech" && (
              <Link className="btn sm" href={`/leads?lead=${v.leads.id}`}>
                {t.pl.agenda.openLead}
              </Link>
            )}
          </div>
        </div>
        {(v.preferred_notes || v.cancel_reason) && (
          <div>
            <h4>{t.pl.agenda.notes}</h4>
            <div className="sm">{v.preferred_notes || v.cancel_reason}</div>
          </div>
        )}
      </div>
    </DrawerFrame>
  );
}
