import Link from "next/link";
import { Suspense } from "react";
import { cardClass } from "@/components/panel/styles";
import {
  Badge,
  Empty,
  PageHeader,
  PageSkeleton,
  STAGE_TONE,
  URGENCY_TONE,
} from "@/components/panel/ui";
import { getDictionary } from "@/lib/i18n/server";
import { formatPhone, label, leadName, timeAgo } from "@/lib/panel/format";
import { getPanelContext } from "@/lib/panel/session";
import { cn } from "@/lib/utils";
import { LeadSearch } from "./lead-search";

export const metadata = { title: "Leads — Plenum" };

const STAGES = [
  "new",
  "contacting",
  "qualified",
  "appointment_requested",
  "appointment_confirmed",
  "won",
  "lost",
  "dormant",
] as const;

export default function LeadsPage({ searchParams }: PageProps<"/leads">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Leads searchParams={searchParams} />
    </Suspense>
  );
}

function one(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

async function Leads({ searchParams }: { searchParams: PageProps<"/leads">["searchParams"] }) {
  const ctx = await getPanelContext();
  const { t } = await getDictionary();
  const params = await searchParams;
  const q = one(params.q).slice(0, 80);
  const stage = (STAGES as readonly string[]).includes(one(params.stage)) ? one(params.stage) : "";
  const campaign = one(params.campaign).slice(0, 200);

  // Campaign filter: leads with an ad attribution for that utm_campaign.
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

  // Funnel counts: one small head query per stage.
  const counts = await Promise.all(
    STAGES.map(async (s) => {
      let countQuery = ctx.db
        .from("leads")
        .select("id", { count: "exact", head: true })
        .eq("tenant_id", ctx.tenantId)
        .eq("stage", s);
      if (campaignLeadIds) countQuery = countQuery.in("id", campaignLeadIds);
      const { count } = await countQuery;
      return [s, count ?? 0] as const;
    }),
  );

  let query = ctx.db
    .from("leads")
    .select(
      "id, first_name, last_name, phone, zip, city, service_type, urgency, stage, created_at, last_inbound_at, last_outbound_at",
    )
    .eq("tenant_id", ctx.tenantId)
    .order("created_at", { ascending: false })
    .limit(200);
  if (stage) query = query.eq("stage", stage);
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

  const href = (s: string) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (s) sp.set("stage", s);
    if (campaign) sp.set("campaign", campaign);
    const qs = sp.toString();
    return qs ? `/leads?${qs}` : "/leads";
  };
  const total = counts.reduce((sum, [, n]) => sum + n, 0);

  return (
    <>
      <PageHeader title={t.leads.title}>
        <LeadSearch defaultValue={q} placeholder={t.leads.search} />
      </PageHeader>

      {campaign && (
        <p className="mb-3 text-sm">
          {t.leads.campaign}: <span className="font-semibold">{campaign}</span>{" "}
          <Link
            href={stage ? `/leads?stage=${stage}` : "/leads"}
            className="text-muted-foreground underline hover:text-brand"
          >
            {t.leads.clearFilter}
          </Link>
        </p>
      )}
      <div className="mb-5 flex flex-wrap gap-2">
        {[["", total] as const, ...counts].map(([s, n]) => (
          <Link
            key={s || "all"}
            href={href(s)}
            className={cn(
              "rounded-full border px-3 py-1.5 text-sm font-medium transition",
              stage === s
                ? "border-brand bg-brand text-white"
                : "border-border bg-card text-muted-foreground hover:border-brand hover:text-brand",
            )}
          >
            {s ? label(t.stage, s) : t.leads.all}
            <span className="ml-1.5 opacity-70">{n}</span>
          </Link>
        ))}
      </div>

      <div className={cn(cardClass, "overflow-x-auto")}>
        {!leads?.length ? (
          <Empty>{t.leads.empty}</Empty>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-border bg-surface-2 text-left text-xs text-muted-foreground uppercase">
              <tr>
                <th className="px-4 py-3 font-semibold">{t.leads.name}</th>
                <th className="px-4 py-3 font-semibold">{t.leads.phone}</th>
                <th className="px-4 py-3 font-semibold">{t.leads.service}</th>
                <th className="px-4 py-3 font-semibold">{t.leads.stage}</th>
                <th className="px-4 py-3 font-semibold">{t.leads.lastContact}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {leads.map((lead) => {
                const last = [lead.last_inbound_at, lead.last_outbound_at, lead.created_at]
                  .filter((v): v is string => Boolean(v))
                  .sort()
                  .at(-1)!;
                return (
                  <tr key={lead.id} className="hover:bg-surface-2">
                    <td className="px-4 py-3">
                      <Link href={`/leads/${lead.id}`} className="font-medium hover:text-brand">
                        {leadName(lead, t.leads.noName)}
                      </Link>
                      {(lead.city || lead.zip) && (
                        <p className="text-xs text-muted-foreground">
                          {[lead.city, lead.zip].filter(Boolean).join(" · ")}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{formatPhone(lead.phone)}</td>
                    <td className="px-4 py-3">
                      {label(t.service, lead.service_type)}
                      {lead.urgency !== "unknown" && lead.urgency !== "normal" && (
                        <span className="ml-2">
                          <Badge tone={URGENCY_TONE[lead.urgency]}>
                            {label(t.urgency, lead.urgency)}
                          </Badge>
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={STAGE_TONE[lead.stage]}>{label(t.stage, lead.stage)}</Badge>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                      {timeAgo(last, t)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
