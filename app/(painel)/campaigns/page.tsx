import Link from "next/link";
import { Suspense } from "react";
import { LinkSeg } from "@/components/plenum/link-seg";
import { ViewLoading } from "@/components/plenum/splash";
import { money, PageHead, Sect } from "@/components/plenum/ui";
import { getDictionary } from "@/lib/i18n/server";
import { label } from "@/lib/panel/format";
import { getPanelContext, requireRole } from "@/lib/panel/session";

export const metadata = { title: "Campaigns — Plenum" };

const PERIODS = ["30", "90", "all"] as const;
const QUALIFIED_PLUS = new Set([
  "qualified",
  "appointment_requested",
  "appointment_confirmed",
  "won",
]);
const CONFIRMED_PLUS = new Set(["appointment_confirmed", "won"]);
const UPLOAD_PILL: Record<string, string> = {
  sent: "good",
  failed: "bad",
  pending: "info",
  skipped: "",
};

/** Start of the period (ISO), or null for all time. */
function periodStart(period: string): string | null {
  if (period === "all") return null;
  return new Date(Date.now() - Number(period) * 86_400_000).toISOString();
}

type Row = {
  key: string;
  name: string;
  campaign: string | null;
  leads: number;
  qualified: number;
  confirmed: number;
  won: number;
  revenueCents: number;
};

export default function CampaignsPage({ searchParams }: PageProps<"/campaigns">) {
  return (
    <Suspense fallback={<ViewLoading />}>
      <Campaigns searchParams={searchParams} />
    </Suspense>
  );
}

async function Campaigns({
  searchParams,
}: {
  searchParams: PageProps<"/campaigns">["searchParams"];
}) {
  const ctx = await getPanelContext();
  requireRole(ctx, ["owner", "manager"]);
  const { t } = await getDictionary();
  const raw = (await searchParams).period;
  const period = (PERIODS as readonly string[]).includes(String(raw)) ? String(raw) : "30";
  const since = periodStart(period);

  let leadQuery = ctx.db
    .from("leads")
    .select("id, stage, deal_value_cents, source_id")
    .eq("tenant_id", ctx.tenantId)
    .order("created_at", { ascending: false })
    .limit(5000);
  if (since) leadQuery = leadQuery.gte("created_at", since);

  const [leads, sources, attributions, uploads] = await Promise.all([
    leadQuery,
    ctx.db.from("lead_sources").select("id, name").eq("tenant_id", ctx.tenantId),
    ctx.db
      .from("lead_attributions")
      .select("lead_id, utm_campaign, utm_source, created_at")
      .eq("tenant_id", ctx.tenantId)
      .order("created_at")
      .limit(10000),
    ctx.db
      .from("ad_conversion_uploads")
      .select("conversion, status")
      .eq("tenant_id", ctx.tenantId)
      .limit(10000),
  ]);
  for (const r of [leads, sources, attributions, uploads]) if (r.error) throw r.error;

  // Each lead counts once, under its latest ad attribution (last click), else its source.
  const latest = new Map<string, { utm_campaign: string | null; utm_source: string | null }>();
  for (const a of attributions.data ?? []) latest.set(a.lead_id, a);
  const sourceName = new Map((sources.data ?? []).map((s) => [s.id, s.name]));

  const rows = new Map<string, Row>();
  for (const lead of leads.data ?? []) {
    const attribution = latest.get(lead.id);
    const campaign = attribution?.utm_campaign ?? null;
    const key = attribution ? `campaign:${campaign ?? ""}` : `source:${lead.source_id ?? ""}`;
    const name = attribution
      ? (campaign ??
        `${t.reports.noCampaign}${attribution.utm_source ? ` · ${attribution.utm_source}` : ""}`)
      : (sourceName.get(lead.source_id ?? "") ?? "—");
    const row = rows.get(key) ?? {
      key,
      name,
      campaign,
      leads: 0,
      qualified: 0,
      confirmed: 0,
      won: 0,
      revenueCents: 0,
    };
    row.leads += 1;
    if (QUALIFIED_PLUS.has(lead.stage)) row.qualified += 1;
    if (CONFIRMED_PLUS.has(lead.stage)) row.confirmed += 1;
    if (lead.stage === "won") {
      row.won += 1;
      row.revenueCents += lead.deal_value_cents ?? 0;
    }
    rows.set(key, row);
  }
  const sorted = [...rows.values()].sort((a, b) => b.leads - a.leads);
  const total = sorted.reduce(
    (sum, r) => ({
      leads: sum.leads + r.leads,
      qualified: sum.qualified + r.qualified,
      confirmed: sum.confirmed + r.confirmed,
      won: sum.won + r.won,
      revenueCents: sum.revenueCents + r.revenueCents,
    }),
    { leads: 0, qualified: 0, confirmed: 0, won: 0, revenueCents: 0 },
  );

  const uploadCounts = new Map<string, number>();
  for (const u of uploads.data ?? []) {
    const k = `${u.conversion}:${u.status}`;
    uploadCounts.set(k, (uploadCounts.get(k) ?? 0) + 1);
  }

  const pct = (n: number, of: number) => (of ? ` (${Math.round((n / of) * 100)}%)` : "");

  return (
    <>
      <PageHead
        eyebrow={`${t.pl.nav.sales} · ${ctx.tenant.name}`}
        title={t.reports.title}
        sub={t.reports.subtitle}
      >
        <LinkSeg
          value={period}
          options={PERIODS.map((p) => ({
            value: p,
            label: p === "all" ? t.reports.allTime : t.reports.days.replace("{n}", p),
          }))}
          hrefs={Object.fromEntries(PERIODS.map((p) => [p, `/campaigns?period=${p}`]))}
        />
      </PageHead>

      <div className="card" style={{ marginBottom: 16 }}>
        {sorted.length === 0 ? (
          <div className="empty">
            <h4>{t.reports.empty}</h4>
          </div>
        ) : (
          <div className="tw">
            <table>
              <thead>
                <tr>
                  <th>{t.reports.channel}</th>
                  <th className="n">{t.reports.leads}</th>
                  <th className="n">{t.reports.qualified}</th>
                  <th className="n">{t.reports.confirmed}</th>
                  <th className="n">{t.reports.won}</th>
                  <th className="n">{t.reports.revenue}</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((r) => (
                  <tr key={r.key}>
                    <td>
                      {r.campaign ? (
                        <Link href={`/leads?campaign=${encodeURIComponent(r.campaign)}`}>
                          <b>{r.name}</b>
                        </Link>
                      ) : (
                        <b>{r.name}</b>
                      )}
                    </td>
                    <td className="n">{r.leads}</td>
                    <td className="n">
                      {r.qualified}
                      <span className="sm">{pct(r.qualified, r.leads)}</span>
                    </td>
                    <td className="n">
                      {r.confirmed}
                      <span className="sm">{pct(r.confirmed, r.leads)}</span>
                    </td>
                    <td className="n">
                      {r.won}
                      <span className="sm">{pct(r.won, r.leads)}</span>
                    </td>
                    <td className="n">
                      <b>{money(r.revenueCents)}</b>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>
                    <b>Total</b>
                  </td>
                  <td className="n">
                    <b>{total.leads}</b>
                  </td>
                  <td className="n">
                    <b>{total.qualified}</b>
                  </td>
                  <td className="n">
                    <b>{total.confirmed}</b>
                  </td>
                  <td className="n">
                    <b>{total.won}</b>
                  </td>
                  <td className="n">
                    <b>{money(total.revenueCents)}</b>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      <Sect title={t.reports.uploads}>
        <div className="sm" style={{ marginBottom: 12 }}>
          {t.reports.uploadsHint}
        </div>
        <div className="grid g3">
          {(["qualified", "appointment_confirmed", "won"] as const).map((conversion) => (
            <div
              key={conversion}
              style={{ border: "1px solid var(--line)", borderRadius: 12, padding: "10px 12px" }}
            >
              <b style={{ display: "block", marginBottom: 8 }}>{label(t.conversion, conversion)}</b>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {(["sent", "pending", "failed", "skipped"] as const).map((status) => {
                  const n = uploadCounts.get(`${conversion}:${status}`) ?? 0;
                  return n > 0 ? (
                    <span key={status} className={`pill ${UPLOAD_PILL[status]}`}>
                      {label(t.uploadStatus, status)}: {n}
                    </span>
                  ) : null;
                })}
              </div>
            </div>
          ))}
        </div>
      </Sect>
    </>
  );
}
