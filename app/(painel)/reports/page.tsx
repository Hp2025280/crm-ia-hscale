import Link from "next/link";
import { Suspense } from "react";
import { cardClass } from "@/components/panel/styles";
import { Badge, Empty, PageHeader, PageSkeleton, Section, type Tone } from "@/components/panel/ui";
import { getDictionary } from "@/lib/i18n/server";
import { formatMoney, label } from "@/lib/panel/format";
import { getPanelContext } from "@/lib/panel/session";
import { cn } from "@/lib/utils";

export const metadata = { title: "Campaigns — Plenum" };

const PERIODS = ["30", "90", "all"] as const;
const QUALIFIED_PLUS = new Set([
  "qualified",
  "appointment_requested",
  "appointment_confirmed",
  "won",
]);
const CONFIRMED_PLUS = new Set(["appointment_confirmed", "won"]);
const UPLOAD_TONE: Record<string, Tone> = {
  sent: "good",
  failed: "bad",
  pending: "brand",
  skipped: "neutral",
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

export default function ReportsPage({ searchParams }: PageProps<"/reports">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Reports searchParams={searchParams} />
    </Suspense>
  );
}

async function Reports({ searchParams }: { searchParams: PageProps<"/reports">["searchParams"] }) {
  const ctx = await getPanelContext();
  const { locale, t } = await getDictionary();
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
      <PageHeader title={t.reports.title}>
        <div className="flex gap-2">
          {PERIODS.map((p) => (
            <Link
              key={p}
              href={`/reports?period=${p}`}
              className={cn(
                "rounded-full border px-3 py-1.5 text-sm font-medium transition",
                period === p
                  ? "border-brand bg-brand text-white"
                  : "border-border bg-card text-muted-foreground hover:border-brand hover:text-brand",
              )}
            >
              {p === "all" ? t.reports.allTime : t.reports.days.replace("{n}", p)}
            </Link>
          ))}
        </div>
      </PageHeader>
      <p className="-mt-4 mb-5 text-sm text-muted-foreground">{t.reports.subtitle}</p>

      <div className={cn(cardClass, "mb-5 overflow-x-auto")}>
        {sorted.length === 0 ? (
          <Empty>{t.reports.empty}</Empty>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-border bg-surface-2 text-left text-xs text-muted-foreground uppercase">
              <tr>
                <th className="px-4 py-3 font-semibold">{t.reports.channel}</th>
                <th className="px-4 py-3 text-right font-semibold">{t.reports.leads}</th>
                <th className="px-4 py-3 text-right font-semibold">{t.reports.qualified}</th>
                <th className="px-4 py-3 text-right font-semibold">{t.reports.confirmed}</th>
                <th className="px-4 py-3 text-right font-semibold">{t.reports.won}</th>
                <th className="px-4 py-3 text-right font-semibold">{t.reports.revenue}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {sorted.map((r) => (
                <tr key={r.key} className="hover:bg-surface-2">
                  <td className="px-4 py-3 font-medium">
                    {r.campaign ? (
                      <Link
                        href={`/leads?campaign=${encodeURIComponent(r.campaign)}`}
                        className="hover:text-brand"
                      >
                        {r.name}
                      </Link>
                    ) : (
                      r.name
                    )}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{r.leads}</td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {r.qualified}
                    <span className="text-muted-foreground">{pct(r.qualified, r.leads)}</span>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {r.confirmed}
                    <span className="text-muted-foreground">{pct(r.confirmed, r.leads)}</span>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {r.won}
                    <span className="text-muted-foreground">{pct(r.won, r.leads)}</span>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {formatMoney(r.revenueCents, locale)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t border-border bg-surface-2 font-semibold">
              <tr>
                <td className="px-4 py-3">Total</td>
                <td className="px-4 py-3 text-right tabular-nums">{total.leads}</td>
                <td className="px-4 py-3 text-right tabular-nums">{total.qualified}</td>
                <td className="px-4 py-3 text-right tabular-nums">{total.confirmed}</td>
                <td className="px-4 py-3 text-right tabular-nums">{total.won}</td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {formatMoney(total.revenueCents, locale)}
                </td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>

      <Section title={t.reports.uploads}>
        <p className="mb-3 text-sm text-muted-foreground">{t.reports.uploadsHint}</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {(["qualified", "appointment_confirmed", "won"] as const).map((conversion) => (
            <div key={conversion} className="rounded-lg border border-border p-3">
              <p className="mb-2 text-sm font-medium">{label(t.conversion, conversion)}</p>
              <div className="flex flex-wrap gap-1.5">
                {(["sent", "pending", "failed", "skipped"] as const).map((status) => {
                  const n = uploadCounts.get(`${conversion}:${status}`) ?? 0;
                  return n > 0 ? (
                    <Badge key={status} tone={UPLOAD_TONE[status]}>
                      {label(t.uploadStatus, status)}: {n}
                    </Badge>
                  ) : null;
                })}
              </div>
            </div>
          ))}
        </div>
      </Section>
    </>
  );
}
