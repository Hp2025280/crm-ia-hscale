import Link from "next/link";
import { Suspense } from "react";
import { LinkSeg } from "@/components/plenum/link-seg";
import { ViewLoading } from "@/components/plenum/splash";
import { money, PageHead, URGENCY_PILL } from "@/components/plenum/ui";
import { getDictionary } from "@/lib/i18n/server";
import { formatDay, label, todayIn, zonedTimeToUtc } from "@/lib/panel/format";
import { getPanelContext, isManager, requireRole } from "@/lib/panel/session";
import {
  financingPlans,
  nextStep,
  reactivationEligible,
  recoveryCadence,
  recoveryPriority,
} from "@/lib/recovery/rules";
import { OutcomeButtons } from "../leads/drawer-parts";
import { FinancingButton } from "../leads/financing";
import { AttemptButton, CadenceEditor, ReactivateButton } from "./recovery-parts";

export const metadata = { title: "Sales Recovery — Plenum" };

const DAY = 86_400_000;
const TABS = ["priority", "cadence", "react"] as const;
type Tab = (typeof TABS)[number];

/** Request time (render functions may not read the clock directly). */
function nowMs(): number {
  return Date.now();
}

export default function RecoveryPage({ searchParams }: PageProps<"/recovery">) {
  return (
    <Suspense fallback={<ViewLoading />}>
      <Recovery searchParams={searchParams} />
    </Suspense>
  );
}

async function Recovery({
  searchParams,
}: {
  searchParams: PageProps<"/recovery">["searchParams"];
}) {
  const ctx = await getPanelContext();
  requireRole(ctx, ["owner", "manager", "sales", "office"]);
  const { locale, t } = await getDictionary();
  const rec = t.pl3.rec;
  const rp = t.pl3.rp;
  const params = await searchParams;
  const tab: Tab = TABS.find((x) => x === params.tab) ?? "priority";
  const tz = ctx.tenant.timezone;

  let leadsQ = ctx.db
    .from("leads")
    .select(
      "id, first_name, last_name, stage, service_type, urgency, deal_value_cents, next_action_at, won_at, lost_reason, updated_at",
    )
    .eq("tenant_id", ctx.tenantId)
    .in("stage", ["estimate", "recovery", "won", "lost", "dormant"])
    .limit(5000);
  // Salespeople work their own opportunities (Plenum).
  if (ctx.role === "sales") leadsQ = leadsQ.eq("assigned_user_id", ctx.userId);

  const [leadsR, attemptsR, recoveredR, reportsR, settingsR, optedR] = await Promise.all([
    leadsQ,
    ctx.db
      .from("pipeline_events")
      .select("lead_id")
      .eq("tenant_id", ctx.tenantId)
      .eq("type", "follow_up_attempt")
      .limit(20000),
    ctx.db
      .from("pipeline_events")
      .select("lead_id")
      .eq("tenant_id", ctx.tenantId)
      .eq("type", "stage_changed")
      .eq("to_value", "recovery")
      .limit(20000),
    ctx.db
      .from("visit_reports")
      .select("lead_id, objections, created_at")
      .eq("tenant_id", ctx.tenantId)
      .not("objections", "eq", "{}")
      .order("created_at", { ascending: false })
      .limit(2000),
    ctx.db
      .from("tenant_settings")
      .select("financing, recovery_cadence")
      .eq("tenant_id", ctx.tenantId)
      .single(),
    ctx.db
      .from("conversations")
      .select("lead_id")
      .eq("tenant_id", ctx.tenantId)
      .eq("state", "opted_out")
      .limit(20000),
  ]);
  for (const r of [leadsR, attemptsR, recoveredR, reportsR, settingsR, optedR]) {
    if (r.error) throw r.error;
  }
  const optedOut = new Set((optedR.data ?? []).map((c) => c.lead_id));

  const leads = leadsR.data ?? [];
  const attempts = new Map<string, number>();
  for (const e of attemptsR.data ?? []) attempts.set(e.lead_id, (attempts.get(e.lead_id) ?? 0) + 1);
  const wentToRecovery = new Set((recoveredR.data ?? []).map((e) => e.lead_id));
  const lastObjection = new Map<string, string[]>();
  for (const r of reportsR.data ?? []) {
    if (!lastObjection.has(r.lead_id)) lastObjection.set(r.lead_id, r.objections);
  }
  const cadence = recoveryCadence(settingsR.data?.recovery_cadence);
  const plans = financingPlans(settingsR.data?.financing);

  const now = nowMs();
  const today = todayIn(tz, new Date(now));
  const startOfToday = zonedTimeToUtc(today, "00:00", tz).getTime();
  const endOfToday = startOfToday + DAY;
  const at = (iso: string | null) => (iso ? Date.parse(iso) : NaN);

  const open = leads.filter((l) => l.stage === "estimate" || l.stage === "recovery");
  const overdue = open.filter((l) => at(l.next_action_at) < startOfToday);
  const dueToday = open.filter(
    (l) => at(l.next_action_at) >= startOfToday && at(l.next_action_at) < endOfToday,
  );
  const sum = (list: typeof leads) => list.reduce((a, l) => a + (l.deal_value_cents ?? 0), 0);
  const recovered = sum(
    leads.filter(
      (l) => l.stage === "won" && wentToRecovery.has(l.id) && at(l.won_at) > now - 90 * DAY,
    ),
  );
  const old = leads
    .filter((l) => reactivationEligible(l, now, optedOut.has(l.id)))
    .sort((a, b) => (b.deal_value_cents ?? 0) - (a.deal_value_cents ?? 0));

  const name = (l: { first_name: string | null; last_name: string | null }) =>
    [l.first_name, l.last_name].filter(Boolean).join(" ") || "—";
  const tabHref = (x: Tab) => (x === "priority" ? "/recovery" : `/recovery?tab=${x}`);

  return (
    <>
      <PageHead
        eyebrow={`${t.pl.nav.sales} · ${ctx.tenant.name}`}
        title={rec.title}
        sub={rec.sub}
      />

      <div className="kpis">
        <div className="kpi hl">
          <div className="l">{rec.open}</div>
          <div className="v">{money(sum(open))}</div>
          <div className="n">
            {open.length} {rec.opps}
          </div>
        </div>
        <div className="kpi">
          <div className="l">{rec.overdue}</div>
          <div className="v" style={{ color: overdue.length ? "var(--bad)" : "inherit" }}>
            {overdue.length}
          </div>
          <div className="n">
            {money(sum(overdue))} {rec.atRisk}
          </div>
        </div>
        <div className="kpi">
          <div className="l">{rec.today}</div>
          <div className="v">{dueToday.length}</div>
          <div className="n">{rec.dueToday}</div>
        </div>
        <div className="kpi">
          <div className="l">{rec.recovered}</div>
          <div className="v">{money(recovered)}</div>
          <div className="n">{rec.last90}</div>
        </div>
      </div>

      <LinkSeg
        tabs
        value={tab}
        options={[
          { value: "priority", label: rec.t1 },
          { value: "cadence", label: rec.t2 },
          { value: "react", label: `${rec.t3} (${old.length})` },
        ]}
        hrefs={Object.fromEntries(TABS.map((x) => [x, tabHref(x)]))}
      />

      {tab === "priority" && (
        <div className="card">
          {open.length ? (
            <div className="tw">
              <table>
                <thead>
                  <tr>
                    <th>{rec.lead}</th>
                    <th className="n">{rec.value}</th>
                    <th>{rec.temp}</th>
                    <th>{rec.step}</th>
                    <th>{rec.nextContact}</th>
                    <th className="n">{rec.attempts}</th>
                    <th>{rec.lastObj}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {[...open]
                    .sort((a, b) => recoveryPriority(b, now) - recoveryPriority(a, now))
                    .map((l) => {
                      const n = attempts.get(l.id) ?? 0;
                      const done = n >= cadence.length && !l.next_action_at;
                      const step = nextStep(cadence, n);
                      const late = at(l.next_action_at) < startOfToday;
                      const temp = URGENCY_PILL[l.urgency];
                      const objs = lastObjection.get(l.id) ?? [];
                      return (
                        <tr key={l.id}>
                          <td>
                            <Link href={`/leads?lead=${l.id}`}>
                              <b>{name(l)}</b>
                            </Link>
                            <div className="sm">
                              {label(t.stage, l.stage)}
                              {l.service_type !== "unknown"
                                ? ` · ${label(t.service, l.service_type)}`
                                : ""}
                            </div>
                          </td>
                          <td className="n">
                            <b>{money(l.deal_value_cents ?? 0)}</b>
                          </td>
                          <td>
                            {temp ? <span className={`pill ${temp}`}>{rec.temps[temp]}</span> : "—"}
                          </td>
                          <td>
                            {done ? <span className="sm">{rec.cadDone}</span> : rec.ch[step.ch]}
                          </td>
                          <td>
                            {l.next_action_at ? (
                              <span className={late ? "pill bad" : "pill"}>
                                {late ? `${rec.overdueTag} · ` : ""}
                                {formatDay(todayIn(tz, new Date(l.next_action_at)), locale)}
                              </span>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className="n">{n}</td>
                          <td className="sm">
                            {objs.map((o) => rp.obj[o as keyof typeof rp.obj] ?? o).join(", ") ||
                              "—"}
                          </td>
                          <td style={{ whiteSpace: "nowrap" }}>
                            <div className="acts" style={{ flexWrap: "nowrap", gap: 6 }}>
                              <AttemptButton leadId={l.id} name={name(l)} />
                              <FinancingButton
                                plans={plans}
                                amountCents={l.deal_value_cents}
                                iconOnly
                              />
                              <OutcomeButtons
                                leadId={l.id}
                                name={name(l)}
                                valueCents={l.deal_value_cents}
                                stage={l.stage}
                                compact
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty">
              <h4>{rec.empty}</h4>
              <div>{rec.emptySub}</div>
            </div>
          )}
        </div>
      )}

      {tab === "cadence" && (
        <CadenceEditor
          steps={cadence}
          counts={cadence.map((_, i) => open.filter((l) => (attempts.get(l.id) ?? 0) === i).length)}
          canEdit={isManager(ctx.role)}
        />
      )}

      {tab === "react" && (
        <div className="card">
          <div className="card-h">
            <h3>{rec.t3}</h3>
            <span className="hint">{rec.reactSub}</span>
          </div>
          {old.length ? (
            old.slice(0, 30).map((l) => (
              <div className="li" key={l.id}>
                <div className="grow">
                  <Link href={`/leads?lead=${l.id}`}>
                    <b>{name(l)}</b>
                  </Link>
                  <div className="sm">
                    {l.service_type !== "unknown" ? `${label(t.service, l.service_type)} · ` : ""}
                    {l.stage === "lost"
                      ? `${rp.loss[(l.lost_reason ?? "other") as keyof typeof rp.loss] ?? l.lost_reason}`
                      : rec.stale}
                  </div>
                </div>
                <b>{money(l.deal_value_cents ?? 0)}</b>
                <ReactivateButton leadId={l.id} />
              </div>
            ))
          ) : (
            <div className="empty">
              <h4>{rec.noOld}</h4>
            </div>
          )}
        </div>
      )}
    </>
  );
}
