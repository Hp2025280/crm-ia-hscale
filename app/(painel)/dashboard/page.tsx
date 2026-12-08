import type { ReactNode } from "react";
import { Suspense } from "react";
import { LinkSeg } from "@/components/plenum/link-seg";
import { ViewLoading } from "@/components/plenum/splash";
import { Av, money, moneyShort, PageHead } from "@/components/plenum/ui";
import { getDictionary } from "@/lib/i18n/server";
import {
  buckets,
  computeMetrics,
  delta,
  formatDuration,
  type MetricLead,
  type MetricVisit,
  OPEN_QUOTE_STAGES,
  pct,
} from "@/lib/panel/metrics";
import { getPanelContext, requireRole } from "@/lib/panel/session";
import { BarChart, LineChart } from "./charts";
import { type Period, PERIODS } from "./periods";

export const metadata = { title: "Dashboard — Plenum" };

const DAY = 86_400_000;

/** Request time (module helper: render functions may not read the clock directly). */
function nowMs(): number {
  return Date.now();
}

export default function DashboardPage(props: PageProps<"/dashboard">) {
  return (
    <Suspense fallback={<ViewLoading />}>
      <Dashboard searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Dashboard({
  searchParams,
}: {
  searchParams: PageProps<"/dashboard">["searchParams"];
}) {
  const ctx = await getPanelContext();
  requireRole(ctx, ["owner", "manager", "sales"]);
  const { locale, t } = await getDictionary();
  const d = t.pl2.dash;
  const raw = (await searchParams).p;
  const period: Period = PERIODS.find((p) => p === raw) ?? "30";

  let leadsQ = ctx.db
    .from("leads")
    .select(
      "id, created_at, stage, deal_value_cents, won_at, first_human_attempt_at, lost_reason, assigned_user_id, source_id",
    )
    .eq("tenant_id", ctx.tenantId)
    .order("created_at")
    .limit(10000);
  // Salespeople see their own numbers (Plenum: sales see only their leads).
  if (ctx.role === "sales") leadsQ = leadsQ.eq("assigned_user_id", ctx.userId);

  const [leadsR, visitsR, eventsR, membersR, sourcesR, requestsR] = await Promise.all([
    leadsQ,
    ctx.db
      .from("appointment_requests")
      .select("lead_id, status, confirmed_start")
      .eq("tenant_id", ctx.tenantId)
      .limit(10000),
    ctx.db
      .from("pipeline_events")
      .select("lead_id, to_value")
      .eq("tenant_id", ctx.tenantId)
      .eq("type", "stage_changed")
      .in("to_value", ["estimate", "recovery"])
      .limit(20000),
    ctx.db
      .from("memberships")
      .select("user_id, display_name, role")
      .eq("tenant_id", ctx.tenantId)
      .order("created_at"),
    ctx.db
      .from("lead_sources")
      .select("id, name")
      .eq("tenant_id", ctx.tenantId)
      .order("created_at"),
    ctx.db
      .from("appointment_requests")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", ctx.tenantId)
      .eq("status", "requested"),
  ]);
  for (const r of [leadsR, visitsR, eventsR, membersR, sourcesR, requestsR])
    if (r.error) throw r.error;

  const leads: MetricLead[] = leadsR.data ?? [];
  const leadIds = new Set(leads.map((l) => l.id));
  const visits: MetricVisit[] = (visitsR.data ?? []).filter((v) => leadIds.has(v.lead_id));
  const reached = { estimate: new Set<string>(), recovery: new Set<string>() };
  for (const e of eventsR.data ?? []) {
    if (e.to_value === "estimate") reached.estimate.add(e.lead_id);
    if (e.to_value === "recovery") reached.recovery.add(e.lead_id);
  }

  const now = nowMs();
  const to = now + 1;
  const days = period === "all" ? null : Number(period);
  const first = leads[0] ? Date.parse(leads[0].created_at) : now;
  const from = days ? now - days * DAY : Math.min(now - 30 * DAY, first - DAY);
  const m = computeMetrics(leads, visits, reached, from, to);
  const pm = days ? computeMetrics(leads, visits, reached, from - days * DAY, from) : null;

  const head = (
    <PageHead eyebrow={`${t.pl.nav.overview} · ${ctx.tenant.name}`} title={d.title} sub={d.sub}>
      <LinkSeg
        value={period}
        options={PERIODS.map((p) => ({ value: p, label: d.periods[p] }))}
        hrefs={Object.fromEntries(
          PERIODS.map((p) => [p, p === "30" ? "/dashboard" : `/dashboard?p=${p}`]),
        )}
      />
    </PageHead>
  );
  if (leads.length === 0) {
    return (
      <>
        {head}
        <div className="card">
          <div className="empty">
            <h4>{d.emptyTitle}</h4>
            <div>{d.emptySub}</div>
          </div>
        </div>
      </>
    );
  }

  // Money on the table: open quotes, quotes in recovery, uncalled new leads, visits to confirm.
  const sum = (list: MetricLead[]) => list.reduce((a, l) => a + (l.deal_value_cents ?? 0), 0);
  const est = leads.filter((l) => l.stage === "estimate");
  const rec = leads.filter((l) => l.stage === "recovery");
  const unc = leads.filter((l) => l.stage === "new" && !l.first_human_attempt_at);
  const potential = sum(leads.filter((l) => OPEN_QUOTE_STAGES.has(l.stage)));

  const nb = period === "7" ? 7 : period === "30" ? 10 : period === "90" ? 13 : 12;
  const B = buckets(leads, from, to, nb);
  const fmt = new Intl.DateTimeFormat(locale === "pt" ? "pt-BR" : "en-US", {
    month: "short",
    day: "numeric",
    timeZone: ctx.tenant.timezone,
  });
  const labels = B.starts.map((s) => fmt.format(new Date(s)));

  const funnel: [string, number][] = [
    [d.fun.leads, m.total],
    [d.fun.contacted, m.contacted],
    [d.fun.booked, m.booked],
    [d.fun.visited, m.visitedLeads],
    [d.fun.estimate, m.est],
    [d.fun.won, m.won],
  ];

  const reasons = new Map<string, number>();
  for (const l of m.lost) {
    const raw = l.lost_reason?.trim();
    const key = raw ? (t.pl3.rp.loss[raw as keyof typeof t.pl3.rp.loss] ?? raw) : d.noReason;
    reasons.set(key, (reasons.get(key) ?? 0) + 1);
  }
  const reasonList = [...reasons.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  const reasonMax = reasonList[0]?.[1] ?? 1;

  const members = membersR.data ?? [];
  const byMember = members
    .filter((x) => x.role !== "tech")
    .map((x) => ({
      id: x.user_id,
      name: x.display_name || "—",
      role: t.team.roles[x.role as keyof typeof t.team.roles] ?? x.role,
      m: computeMetrics(
        leads.filter((l) => l.assigned_user_id === x.user_id),
        visits,
        reached,
        from,
        to,
      ),
    }))
    .filter((r) => r.m.total > 0 || r.m.won > 0 || ctx.role !== "sales");
  const unassigned = computeMetrics(
    leads.filter((l) => !l.assigned_user_id),
    visits,
    reached,
    from,
    to,
  );

  const sources = [
    ...(sourcesR.data ?? []).map((s) => ({ id: s.id as string | null, name: s.name })),
    { id: null, name: d.noSource },
  ]
    .map((s) => ({
      ...s,
      m: computeMetrics(
        leads.filter((l) => l.source_id === s.id),
        visits,
        reached,
        from,
        to,
      ),
    }))
    .filter((s) => s.m.total > 0 || s.m.won > 0 || s.id !== null);

  const dur = (v: number | null) => (v === null ? "—" : formatDuration(v));
  const dl = (cur: number, prev: number | null | undefined, lowerIsBetter = false) => {
    const r = delta(cur, prev, lowerIsBetter);
    return r && r.text === "new" ? { ...r, text: d.isNew } : r;
  };

  return (
    <>
      {head}
      <div className="money">
        <div className="mo-t">
          <span>{d.mo.title}</span>
          <b>{money(sum(est) + sum(rec) + sum(unc))}</b>
          <small>{d.mo.sub}</small>
        </div>
        <div className="mo-g">
          <div>
            <b>{money(sum(est))}</b>
            <span>{d.mo.est.replace("{n}", String(est.length))}</span>
          </div>
          <div>
            <b>{money(sum(rec))}</b>
            <span>{d.mo.rec.replace("{n}", String(rec.length))}</span>
          </div>
          <div>
            <b>{unc.length}</b>
            <span>{d.mo.unc}</span>
          </div>
          <div>
            <b>{requestsR.count ?? 0}</b>
            <span>{d.mo.req}</span>
          </div>
        </div>
      </div>

      <div className="kpis">
        <Kpi
          hl
          label={d.k.revenue}
          value={money(m.rev)}
          note={`${m.won} ${d.k.jobs}`}
          dl={dl(m.rev, pm?.rev)}
        />
        <Kpi label={d.k.leads} value={m.total} note={d.k.inPeriod} dl={dl(m.total, pm?.total)} />
        <Kpi
          label={d.k.resp}
          value={dur(m.avgRespMs)}
          note={d.k.respN}
          dl={
            m.avgRespMs !== null && pm?.avgRespMs != null
              ? dl(m.avgRespMs, pm.avgRespMs, true)
              : null
          }
        />
        <Kpi
          label={d.k.contact}
          value={pct(m.contactRate)}
          note={d.k.contactN}
          dl={dl(m.contactRate, pm?.contactRate)}
        />
      </div>
      <div className="kpis">
        <Kpi
          label={d.k.book}
          value={pct(m.bookRate)}
          note={d.k.bookN}
          dl={dl(m.bookRate, pm?.bookRate)}
        />
        <Kpi
          label={d.k.visits}
          value={m.visits}
          note={d.k.inPeriod}
          dl={dl(m.visits, pm?.visits)}
        />
        <Kpi label={d.k.est} value={m.est} note={d.k.estN} dl={dl(m.est, pm?.est)} />
        <Kpi
          label={d.k.close}
          value={pct(m.closeRate)}
          note={d.k.closeN}
          dl={dl(m.closeRate, pm?.closeRate)}
        />
        <Kpi
          label={d.k.ticket}
          value={money(m.ticket)}
          note={d.k.ticketN}
          dl={dl(m.ticket, pm?.ticket)}
        />
      </div>
      <div className="kpis">
        <Kpi
          label={d.k.recovered}
          value={money(m.rec)}
          note={d.k.recoveredN}
          dl={dl(m.rec, pm?.rec)}
        />
        <Kpi label={d.k.potential} value={money(potential)} note={d.k.potentialN} />
        <Kpi
          label={d.k.lost}
          value={m.lost.length}
          note={`${money(sum(m.lost))} ${d.k.lostN}`}
          dl={dl(m.lost.length, pm?.lost.length, true)}
        />
      </div>

      <div className="grid g21" style={{ marginBottom: 16 }}>
        <div className="card">
          <div className="card-h">
            <h3>{d.revTrend}</h3>
          </div>
          <LineChart values={B.rev} labels={labels} format={moneyShort} />
        </div>
        <div className="card">
          <div className="card-h">
            <h3>{d.funnel}</h3>
          </div>
          <div className="fun">
            {funnel.map(([label, value]) => (
              <div className="fr" key={label}>
                <div className="ft">
                  <span>{label}</span>
                  <b>
                    {value} <span className="sm">{pct(value / (m.total || 1))}</span>
                  </b>
                </div>
                <div className="fk">
                  <i style={{ width: `${Math.max(2, (value / (m.total || 1)) * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid g2" style={{ marginBottom: 16 }}>
        <div className="card">
          <div className="card-h">
            <h3>{d.newLeads}</h3>
          </div>
          <BarChart values={B.cnt} labels={labels} />
        </div>
        <div className="card">
          <div className="card-h">
            <h3>{d.lossReasons}</h3>
            <span className="hint">
              {m.lost.length} {d.k.lostN}
            </span>
          </div>
          {reasonList.length ? (
            <div className="hb">
              {reasonList.map(([reason, count]) => (
                <div key={reason}>
                  <div className="hb-t">
                    <span>{reason}</span>
                    <b>{count}</b>
                  </div>
                  <div className="hb-k">
                    <i className="r" style={{ width: `${(count / reasonMax) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty">
              <h4>{d.noLoss}</h4>
            </div>
          )}
        </div>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-h">
          <h3>{d.byEmp}</h3>
        </div>
        <div className="tw">
          <table>
            <thead>
              <tr>
                <th>{d.col.name}</th>
                <th>{t.team.role}</th>
                <th className="n">{d.k.leads}</th>
                <th className="n">{d.k.contact}</th>
                <th className="n">{d.k.resp}</th>
                <th className="n">{d.col.booked}</th>
                <th className="n">{d.col.won}</th>
                <th className="n">{d.k.close}</th>
                <th className="n">{d.k.revenue}</th>
              </tr>
            </thead>
            <tbody>
              {byMember.map((r) => (
                <tr key={r.id}>
                  <td>
                    <span className="who">
                      <Av name={r.name} id={r.id} />
                      <b>{r.name}</b>
                    </span>
                  </td>
                  <td>
                    <span className="pill">{r.role}</span>
                  </td>
                  <MetricCells m={r.m} dur={dur} />
                </tr>
              ))}
              {ctx.role !== "sales" && unassigned.total > 0 && (
                <tr>
                  <td>
                    <b>{d.unassigned}</b>
                  </td>
                  <td />
                  <MetricCells m={unassigned} dur={dur} />
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <div className="card-h">
          <h3>{d.bySrc}</h3>
        </div>
        <div className="tw">
          <table>
            <thead>
              <tr>
                <th>{d.col.source}</th>
                <th className="n">{d.k.leads}</th>
                <th className="n">{d.k.contact}</th>
                <th className="n">{d.k.book}</th>
                <th className="n">{d.k.est}</th>
                <th className="n">{d.col.won}</th>
                <th className="n">{d.k.close}</th>
                <th className="n">{d.k.ticket}</th>
                <th className="n">{d.k.revenue}</th>
              </tr>
            </thead>
            <tbody>
              {sources.map((s) => (
                <tr key={s.id ?? "none"}>
                  <td>
                    <b>{s.name}</b>
                  </td>
                  <td className="n">{s.m.total}</td>
                  <td className="n">{pct(s.m.contactRate)}</td>
                  <td className="n">{pct(s.m.bookRate)}</td>
                  <td className="n">{s.m.est}</td>
                  <td className="n">{s.m.won}</td>
                  <td className="n">{pct(s.m.closeRate)}</td>
                  <td className="n">{money(s.m.ticket)}</td>
                  <td className="n">
                    <b>{money(s.m.rev)}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function Kpi(props: {
  label: string;
  value: ReactNode;
  note?: string;
  dl?: { cls: string; text: string } | null;
  hl?: boolean;
}) {
  return (
    <div className={props.hl ? "kpi hl" : "kpi"}>
      <div className="l">
        <span>{props.label}</span>
        {props.dl && <span className={`dl ${props.dl.cls}`}>{props.dl.text}</span>}
      </div>
      <div className="v">{props.value}</div>
      <div className="n">{props.note}</div>
    </div>
  );
}

function MetricCells({
  m,
  dur,
}: {
  m: ReturnType<typeof computeMetrics>;
  dur: (v: number | null) => string;
}) {
  return (
    <>
      <td className="n">{m.total}</td>
      <td className="n">{pct(m.contactRate)}</td>
      <td className="n">{dur(m.avgRespMs)}</td>
      <td className="n">{m.booked}</td>
      <td className="n">{m.won}</td>
      <td className="n">{pct(m.closeRate)}</td>
      <td className="n">
        <b>{money(m.rev)}</b>
      </td>
    </>
  );
}
