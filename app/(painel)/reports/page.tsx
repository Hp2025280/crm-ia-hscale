import Link from "next/link";
import { Suspense } from "react";
import { LinkSeg } from "@/components/plenum/link-seg";
import { ViewLoading } from "@/components/plenum/splash";
import { Av, money, PageHead } from "@/components/plenum/ui";
import { createSupabaseAdminClient } from "@/lib/db/admin";
import { getDictionary } from "@/lib/i18n/server";
import { formatDateTime, label } from "@/lib/panel/format";
import { getPanelContext } from "@/lib/panel/session";
import { OUTCOMES, type Outcome } from "@/lib/recovery/rules";
import { CloseButton, DrawerFrame } from "../leads/drawer-parts";
import {
  AddPhotosBox,
  CompleteVisitButton,
  NewReportButton,
  type ReportTarget,
} from "./report-form";

export const metadata = { title: "Visit Reports — Plenum" };

const OUTCOME_PILL: Record<string, string> = { won: "good", lost: "bad" };

/** Request time (render functions may not read the clock directly). */
function nowMs(): number {
  return Date.now();
}

export default function ReportsPage({ searchParams }: PageProps<"/reports">) {
  return (
    <Suspense fallback={<ViewLoading />}>
      <Reports searchParams={searchParams} />
    </Suspense>
  );
}

async function Reports({ searchParams }: { searchParams: PageProps<"/reports">["searchParams"] }) {
  const ctx = await getPanelContext();
  const { locale, t } = await getDictionary();
  const rp = t.pl3.rp;
  const params = await searchParams;
  const outcome = OUTCOMES.find((o) => o === params.o) ?? "all";
  const openId = typeof params.report === "string" ? params.report : null;
  const tech = ctx.role === "tech";
  const tz = ctx.tenant.timezone;

  let reportsQ = ctx.db
    .from("visit_reports")
    .select(
      "id, lead_id, appointment_id, author_user_id, recommended, quote_cents, outcome, objections, created_at, leads (first_name, last_name)",
    )
    .eq("tenant_id", ctx.tenantId)
    .order("created_at", { ascending: false })
    .limit(200);
  if (tech) reportsQ = reportsQ.eq("author_user_id", ctx.userId);
  if (outcome !== "all") reportsQ = reportsQ.eq("outcome", outcome);

  let visitsQ = ctx.db
    .from("appointment_requests")
    .select(
      "id, lead_id, status, confirmed_start, technician_user_id, leads (first_name, last_name, service_type, deal_value_cents)",
    )
    .eq("tenant_id", ctx.tenantId)
    .in("status", ["confirmed", "completed"])
    .not("confirmed_start", "is", null)
    .order("confirmed_start", { ascending: false })
    .limit(200);
  if (tech) visitsQ = visitsQ.eq("technician_user_id", ctx.userId);

  const [reportsR, visitsR, reportedR, membersR] = await Promise.all([
    reportsQ,
    visitsQ,
    ctx.db
      .from("visit_reports")
      .select("appointment_id")
      .eq("tenant_id", ctx.tenantId)
      .not("appointment_id", "is", null)
      .limit(5000),
    ctx.db.from("memberships").select("user_id, display_name").eq("tenant_id", ctx.tenantId),
  ]);
  for (const r of [reportsR, visitsR, reportedR, membersR]) if (r.error) throw r.error;

  const names = new Map((membersR.data ?? []).map((m) => [m.user_id, m.display_name]));
  const reported = new Set((reportedR.data ?? []).map((r) => r.appointment_id));
  const leadName = (l: { first_name: string | null; last_name: string | null } | null) =>
    [l?.first_name, l?.last_name].filter(Boolean).join(" ") || "—";

  const now = nowMs();
  const unreported = (visitsR.data ?? []).filter((v) => !reported.has(v.id));
  const targets: ReportTarget[] = unreported.slice(0, 40).map((v) => ({
    leadId: v.lead_id,
    appointmentId: v.id,
    label: `${leadName(v.leads)} · ${formatDateTime(v.confirmed_start!, tz, locale)}`,
    recommended:
      v.leads?.service_type && v.leads.service_type !== "unknown"
        ? label(t.service, v.leads.service_type)
        : "",
    quoteDollars: v.leads?.deal_value_cents ? v.leads.deal_value_cents / 100 : null,
  }));
  const pending = unreported.filter(
    (v) => v.status === "confirmed" && Date.parse(v.confirmed_start!) < now,
  );
  const canQuote = ctx.role === "owner";

  const filterHref = (o: string) => (o === "all" ? "/reports" : `/reports?o=${o}`);
  const reports = reportsR.data ?? [];

  return (
    <>
      <PageHead eyebrow={`${t.pl.nav.sales} · ${ctx.tenant.name}`} title={rp.title} sub={rp.sub}>
        <NewReportButton targets={targets} canQuote={canQuote} />
      </PageHead>

      <div className="tb">
        <LinkSeg
          chips
          value={outcome}
          options={[
            { value: "all", label: rp.all },
            ...OUTCOMES.map((o) => ({ value: o, label: rp.outcomes[o] })),
          ]}
          hrefs={Object.fromEntries(["all", ...OUTCOMES].map((o) => [o, filterHref(o)]))}
        />
      </div>

      {pending.length > 0 && (
        <div className="card" style={{ marginBottom: 16, borderColor: "#efd9a3" }}>
          <div className="card-h">
            <h3>
              {rp.pending}
              <span className="pill warn" style={{ marginLeft: 8 }}>
                {pending.length}
              </span>
            </h3>
          </div>
          {pending.slice(0, 5).map((v) => {
            const target = targets.find((x) => x.appointmentId === v.id);
            return (
              <div className="li" key={v.id}>
                <div className="grow">
                  <b>{leadName(v.leads)}</b>
                  <div className="sm">
                    {formatDateTime(v.confirmed_start!, tz, locale)}
                    {v.technician_user_id ? ` · ${names.get(v.technician_user_id) ?? ""}` : ""}
                  </div>
                </div>
                {target && <CompleteVisitButton target={target} canQuote={canQuote} />}
              </div>
            );
          })}
        </div>
      )}

      <div className="card">
        {reports.length ? (
          <div className="tw">
            <table>
              <thead>
                <tr>
                  <th>{rp.date}</th>
                  <th>{rp.lead}</th>
                  <th>{rp.recommended}</th>
                  <th className="n">{rp.quote}</th>
                  <th>{rp.outcome}</th>
                  <th>{rp.objections}</th>
                  <th>{rp.by}</th>
                </tr>
              </thead>
              <tbody>
                {reports.map((r) => {
                  const href = `${filterHref(outcome)}${outcome === "all" ? "?" : "&"}report=${r.id}`;
                  const by = r.author_user_id ? (names.get(r.author_user_id) ?? "") : "";
                  return (
                    <tr key={r.id} className="clk">
                      <td className="sm">
                        <Link href={href} scroll={false}>
                          {formatDateTime(r.created_at, tz, locale)}
                        </Link>
                      </td>
                      <td>
                        <Link href={href} scroll={false}>
                          <b>{leadName(r.leads)}</b>
                        </Link>
                      </td>
                      <td>{r.recommended || "—"}</td>
                      <td className="n">{r.quote_cents ? money(r.quote_cents) : "—"}</td>
                      <td>
                        <span className={`pill ${OUTCOME_PILL[r.outcome] ?? "info"}`}>
                          {rp.outcomes[r.outcome as Outcome] ?? r.outcome}
                        </span>
                      </td>
                      <td>
                        {r.objections.length
                          ? r.objections.map((o) => (
                              <span key={o} className="pill warn" style={{ marginRight: 4 }}>
                                {rp.obj[o as keyof typeof rp.obj] ?? o}
                              </span>
                            ))
                          : "—"}
                      </td>
                      <td>
                        {by && (
                          <span className="who" title={by}>
                            <Av name={by} id={r.author_user_id ?? undefined} />
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">
            <h4>{rp.empty}</h4>
            <div>{rp.emptySub}</div>
          </div>
        )}
      </div>

      {openId && (
        <Suspense fallback={null}>
          <ReportDrawer id={openId} closeHref={filterHref(outcome)} />
        </Suspense>
      )}
    </>
  );
}

async function ReportDrawer({ id, closeHref }: { id: string; closeHref: string }) {
  const ctx = await getPanelContext();
  const { locale, t } = await getDictionary();
  const rp = t.pl3.rp;
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;

  let q = ctx.db
    .from("visit_reports")
    .select("*, leads (first_name, last_name)")
    .eq("tenant_id", ctx.tenantId)
    .eq("id", id);
  if (ctx.role === "tech") q = q.eq("author_user_id", ctx.userId);
  const { data: r } = await q.maybeSingle();
  if (!r) return null;

  const [photosR, authorR] = await Promise.all([
    ctx.db
      .from("report_photos")
      .select("id, storage_path, category")
      .eq("tenant_id", ctx.tenantId)
      .eq("report_id", r.id)
      .order("created_at"),
    r.author_user_id
      ? ctx.db
          .from("memberships")
          .select("display_name")
          .eq("tenant_id", ctx.tenantId)
          .eq("user_id", r.author_user_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const photos = photosR.data ?? [];
  // Private bucket: short-lived signed URLs, only for this tenant's rows.
  const signed = photos.length
    ? await createSupabaseAdminClient()
        .storage.from("visit-photos")
        .createSignedUrls(
          photos.map((p) => p.storage_path),
          600,
        )
    : { data: [] };
  const urls = new Map((signed.data ?? []).map((s) => [s.path, s.signedUrl ?? undefined]));

  const name = [r.leads?.first_name, r.leads?.last_name].filter(Boolean).join(" ") || "—";
  const row = (k: string, v: string) =>
    v ? (
      <div>
        <h4>{k}</h4>
        <div style={{ whiteSpace: "pre-wrap" }}>{v}</div>
      </div>
    ) : null;

  return (
    <DrawerFrame closeHref={closeHref} label={rp.report}>
      <div className="hd">
        <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
          <div>
            <h3>{rp.report}</h3>
            <div className="sm" style={{ marginTop: 3 }}>
              {name} · {formatDateTime(r.created_at, ctx.tenant.timezone, locale)}
              {authorR.data?.display_name ? ` · ${authorR.data.display_name}` : ""}
            </div>
          </div>
          <CloseButton closeHref={closeHref} />
        </div>
        <div className="chips" style={{ marginTop: 10 }}>
          <span className={`pill ${OUTCOME_PILL[r.outcome] ?? "info"}`}>
            {rp.outcomes[r.outcome as Outcome] ?? r.outcome}
          </span>
          {r.quote_cents ? <span className="pill">{money(r.quote_cents)}</span> : null}
        </div>
      </div>
      <div className="bd">
        {row(rp.diagnosis, r.diagnosis)}
        {row(rp.work, r.work)}
        {row(rp.recommended, r.recommended)}
        {row(rp.custNotes, r.customer_notes)}
        {r.objections.length > 0 && (
          <div>
            <h4>{rp.objections}</h4>
            <div className="chips">
              {r.objections.map((o) => (
                <span key={o} className="pill warn">
                  {rp.obj[o as keyof typeof rp.obj] ?? o}
                </span>
              ))}
            </div>
          </div>
        )}
        {r.lost_reason && (
          <div>
            <h4>{rp.notClosed}</h4>
            <span className="pill bad">
              {rp.loss[r.lost_reason as keyof typeof rp.loss] ?? r.lost_reason}
            </span>
          </div>
        )}
        {(r.next_step || r.next_date) && (
          <div>
            <h4>{rp.nextStep}</h4>
            {r.next_step ? rp.ns[r.next_step as keyof typeof rp.ns] : ""}
            {r.next_date ? ` · ${r.next_date}` : ""}
          </div>
        )}
        <div>
          <h4>
            {rp.photos} <span className="c">{photos.length}</span>
          </h4>
          {photos.length > 0 ? (
            <div className="att" style={{ marginBottom: 10 }}>
              {photos.map((p) => {
                const url = urls.get(p.storage_path);
                return (
                  <a
                    className="a ph"
                    key={p.id}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- signed private URL */}
                    {url && <img alt="" src={url} />}
                    <span>
                      <b>{rp.ph[p.category as keyof typeof rp.ph] ?? p.category}</b>
                    </span>
                  </a>
                );
              })}
            </div>
          ) : (
            <div className="sm" style={{ marginBottom: 8 }}>
              {rp.noPhotos}
            </div>
          )}
          {(ctx.role !== "tech" || r.author_user_id === ctx.userId) && (
            <AddPhotosBox reportId={r.id} />
          )}
        </div>
        {ctx.role !== "tech" && (
          <div>
            <Link className="btn sm" href={`/leads?lead=${r.lead_id}`}>
              {rp.openLead}: {name}
            </Link>
          </div>
        )}
      </div>
    </DrawerFrame>
  );
}
