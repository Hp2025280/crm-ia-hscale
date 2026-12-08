import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { ViewLoading } from "@/components/plenum/splash";
import { Av, money, PageHead, Pill, StagePill, URGENCY_PILL } from "@/components/plenum/ui";
import { getDictionary } from "@/lib/i18n/server";
import { LEAD_STAGES } from "@/lib/leads/stages";
import { formatPhone, label, leadName, timeAgo } from "@/lib/panel/format";
import { getPanelContext, requireRole } from "@/lib/panel/session";
import { LeadDrawer } from "./lead-drawer";
import { Pipeline, type PipelineCard } from "./pipeline";
import { LeadToolbar } from "./toolbar";

export const metadata = { title: "Leads — Plenum" };

export default function LeadsPage({ searchParams }: PageProps<"/leads">) {
  return (
    <Suspense fallback={<ViewLoading />}>
      <Leads searchParams={searchParams} />
    </Suspense>
  );
}

function one(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

async function Leads({ searchParams }: { searchParams: PageProps<"/leads">["searchParams"] }) {
  const ctx = await getPanelContext();
  requireRole(ctx, ["owner", "manager", "sales", "office"]);
  const { t } = await getDictionary();
  const params = await searchParams;
  const q = one(params.q).slice(0, 80);
  const view = one(params.view) === "list" ? "list" : "board";
  const stage = (LEAD_STAGES as readonly string[]).includes(one(params.stage))
    ? one(params.stage)
    : "";
  const owner = one(params.owner);
  const source = z.uuid().safeParse(one(params.source)).success ? one(params.source) : "";
  const period = ["7", "30", "90"].includes(one(params.period)) ? Number(one(params.period)) : 0;
  const campaign = one(params.campaign).slice(0, 200);
  const openId = z.uuid().safeParse(one(params.lead)).success ? one(params.lead) : null;

  const [members, sources] = await Promise.all([
    ctx.db
      .from("memberships")
      .select("user_id, display_name")
      .eq("tenant_id", ctx.tenantId)
      .order("display_name"),
    ctx.db.from("lead_sources").select("id, name").eq("tenant_id", ctx.tenantId).order("name"),
  ]);
  if (members.error) throw members.error;
  if (sources.error) throw sources.error;
  const memberName = new Map(members.data.map((m) => [m.user_id, m.display_name]));
  const sourceName = new Map(sources.data.map((s) => [s.id, s.name]));

  // Campaign filter (from the Campaigns report): leads with an attribution for that campaign.
  let campaignLeadIds: string[] | null = null;
  if (campaign) {
    const { data, error } = await ctx.db
      .from("lead_attributions")
      .select("lead_id")
      .eq("tenant_id", ctx.tenantId)
      .eq("utm_campaign", campaign)
      .limit(1000);
    if (error) throw error;
    campaignLeadIds = [...new Set(data.map((a) => a.lead_id))];
  }

  let query = ctx.db
    .from("leads")
    .select(
      "id, first_name, last_name, phone, city, service_type, urgency, stage, deal_value_cents, source_id, assigned_user_id, first_human_attempt_at, created_at, last_inbound_at, last_outbound_at",
    )
    .eq("tenant_id", ctx.tenantId)
    .order("created_at", { ascending: false })
    .limit(view === "board" ? 500 : 300);
  if (stage && view === "list") query = query.eq("stage", stage);
  if (owner === "none") query = query.is("assigned_user_id", null);
  else if (z.uuid().safeParse(owner).success) query = query.eq("assigned_user_id", owner);
  if (source) query = query.eq("source_id", source);
  if (period) {
    // Server-side clock: this component is per-request (getPanelContext awaits connection()).
    query = query.gte("created_at", daysAgoIso(period));
  }
  if (campaignLeadIds) query = query.in("id", campaignLeadIds);
  if (q) {
    // Strip characters that have meaning in PostgREST filter syntax.
    const term = q.replace(/[%,()*\\":]/g, " ").trim();
    const digits = term.replace(/\D/g, "");
    const filters = [
      `first_name.ilike.%${term}%`,
      `last_name.ilike.%${term}%`,
      `email.ilike.%${term}%`,
      `zip.ilike.${term}%`,
      `city.ilike.%${term}%`,
    ];
    if (digits.length >= 3) filters.push(`phone.like.%${digits}%`);
    query = query.or(filters.join(","));
  }
  const { data: leads, error } = await query;
  if (error) throw error;

  const now = new Date();
  const lastActivity = (lead: (typeof leads)[number]) =>
    [lead.last_inbound_at, lead.last_outbound_at, lead.created_at]
      .filter((v): v is string => Boolean(v))
      .sort()
      .at(-1)!;
  const ownerOf = (id: string | null) => (id ? { id, name: memberName.get(id) ?? "?" } : null);

  const closeHref = (() => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (k !== "lead" && typeof v === "string" && v) sp.set(k, v);
    }
    const qs = sp.toString();
    return qs ? `/leads?${qs}` : "/leads";
  })();
  const leadHref = (id: string) => `${closeHref}${closeHref.includes("?") ? "&" : "?"}lead=${id}`;

  return (
    <>
      <PageHead
        eyebrow={`${t.pl.leads.eyebrow} · ${ctx.tenant.name}`}
        title={t.leads.title}
        sub={t.pl.leads.sub}
      />
      <LeadToolbar
        view={view}
        owners={members.data.map((m) => ({ value: m.user_id, label: m.display_name }))}
        sources={sources.data.map((s) => ({ value: s.id, label: s.name }))}
      />
      {campaign && (
        <div className="callout">
          {t.leads.campaign}: <b>{campaign}</b> ·{" "}
          <Link href={view === "list" ? "/leads?view=list" : "/leads"}>{t.leads.clearFilter}</Link>
        </div>
      )}

      {view === "board" ? (
        (() => {
          const cards: PipelineCard[] = leads.map((lead) => ({
            id: lead.id,
            stage: lead.stage,
            name: leadName(lead, formatPhone(lead.phone)),
            service: label(t.service, lead.service_type),
            urgency: lead.urgency,
            urgencyLabel: label(t.urgency, lead.urgency),
            valueCents: lead.deal_value_cents,
            source: lead.source_id ? (sourceName.get(lead.source_id) ?? "") : "",
            owner: ownerOf(lead.assigned_user_id),
            ago: timeAgo(lastActivity(lead), t, now),
            waitingMin:
              lead.stage === "new" && !lead.first_human_attempt_at
                ? Math.max(
                    0,
                    Math.round((now.getTime() - new Date(lead.created_at).getTime()) / 60_000),
                  )
                : null,
          }));
          return (
            <Pipeline
              // Remount with fresh server data (realtime refresh, another user moved a lead).
              key={cards.map((c) => `${c.id}:${c.stage}:${c.valueCents}`).join("|")}
              cards={cards}
            />
          );
        })()
      ) : (
        <div className="card" style={{ padding: 0 }}>
          <div className="tw">
            <table>
              <thead>
                <tr>
                  <th>{t.leads.name}</th>
                  <th>{t.pl.drawer.stage}</th>
                  <th>{t.leads.service}</th>
                  <th>{t.pl.leads.value}</th>
                  <th>{t.pl.leads.source}</th>
                  <th>{t.pl.leads.owner}</th>
                  <th>{t.leads.lastContact}</th>
                </tr>
              </thead>
              <tbody>
                {leads.length === 0 && (
                  <tr>
                    <td colSpan={7}>
                      <div className="empty">
                        <h4>{t.leads.empty}</h4>
                      </div>
                    </td>
                  </tr>
                )}
                {leads.map((lead) => {
                  const temp = URGENCY_PILL[lead.urgency];
                  const o = ownerOf(lead.assigned_user_id);
                  return (
                    <tr key={lead.id}>
                      <td>
                        <Link href={leadHref(lead.id)} scroll={false}>
                          <b>{leadName(lead, formatPhone(lead.phone))}</b>
                        </Link>
                        <div className="sm">
                          {[formatPhone(lead.phone), lead.city].filter(Boolean).join(" · ")}
                        </div>
                      </td>
                      <td>
                        <StagePill stage={lead.stage} label={label(t.stage, lead.stage)} />
                      </td>
                      <td>
                        {label(t.service, lead.service_type)}{" "}
                        {temp && <Pill tone={temp}>{label(t.urgency, lead.urgency)}</Pill>}
                      </td>
                      <td>{lead.deal_value_cents !== null ? money(lead.deal_value_cents) : "—"}</td>
                      <td>{lead.source_id ? sourceName.get(lead.source_id) : "—"}</td>
                      <td>{o ? <Av name={o.name} id={o.id} /> : "—"}</td>
                      <td className="sm">{timeAgo(lastActivity(lead), t, now)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {openId && (
        <Suspense fallback={null}>
          <LeadDrawer id={openId} closeHref={closeHref} />
        </Suspense>
      )}
    </>
  );
}

function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}
