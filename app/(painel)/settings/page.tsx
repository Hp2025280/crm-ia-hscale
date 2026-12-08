import { Suspense } from "react";
import { ViewLoading } from "@/components/plenum/splash";
import { PageHead } from "@/components/plenum/ui";
import { getDictionary } from "@/lib/i18n/server";
import { SERVICE_TYPES, type ServiceType } from "@/lib/leads/services";
import { getPanelContext, requireRole } from "@/lib/panel/session";
import { publicEnv, serverEnv } from "@/lib/env";
import { financingPlans } from "@/lib/recovery/rules";
import {
  EDITABLE_TEMPLATES,
  type EditableTemplate,
  LOCKED_TEMPLATES,
  WEEK_DAYS,
  type WeekDay,
} from "@/lib/tenant/editable";
import {
  CompanyForm,
  EditServiceButton,
  HoursForm,
  TemplateForm,
  ZipsForm,
  FinancingPlansForm,
  PublicLinkRow,
} from "./settings-parts";

export const metadata = { title: "Settings — Plenum" };

export default function SettingsPage() {
  return (
    <Suspense fallback={<ViewLoading />}>
      <Settings />
    </Suspense>
  );
}

type Window = { start: string; end: string };

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

async function Settings() {
  const ctx = await getPanelContext();
  requireRole(ctx, ["owner", "manager"]);
  const { t } = await getDictionary();
  const s = t.pl2.set;

  const { data, error } = await ctx.db
    .from("tenant_settings")
    .select("business_hours, services, service_zips, templates, financing")
    .eq("tenant_id", ctx.tenantId)
    .single();
  if (error) throw error;

  const domains = await ctx.db
    .from("landing_domains")
    .select("host")
    .eq("tenant_id", ctx.tenantId)
    .order("host");
  if (domains.error) throw domains.error;
  // Local *.localhost hosts are served by the dev server, on the panel's port.
  const appUrl = new URL(publicEnv().NEXT_PUBLIC_APP_URL);
  const hosts = domains.data
    .map((d) => d.host)
    .filter((h) => serverEnv().NODE_ENV !== "production" || !h.endsWith(".localhost"));
  const base = (host: string) =>
    host.endsWith(".localhost")
      ? `http://${host}${appUrl.port ? `:${appUrl.port}` : ""}`
      : `https://${host}`;

  // Hours: the panel edits one window for the open days (Plenum layout).
  const bh = obj(data.business_hours);
  const weekly = obj(bh.weekly);
  const open = WEEK_DAYS.filter((d) => Array.isArray(weekly[d]) && (weekly[d] as Window[]).length);
  const firstWindow = open[0] ? (weekly[open[0]] as Window[])[0] : undefined;

  const services = (Array.isArray(data.services) ? data.services : [])
    .map(obj)
    .filter(
      (x): x is { key: ServiceType; name: string; questions: string[] } & Record<string, unknown> =>
        SERVICE_TYPES.includes(x.key as ServiceType),
    );
  const templates = obj(data.templates) as Record<string, string | undefined>;

  return (
    <>
      <PageHead eyebrow={`${t.pl.nav.system} · ${ctx.tenant.name}`} title={s.title} sub={s.sub} />
      <div className="grid g2" style={{ marginBottom: 16 }}>
        <div className="card">
          <div className="card-h">
            <h3>{s.company}</h3>
          </div>
          <CompanyForm name={ctx.tenant.name} timezone={ctx.tenant.timezone} />
        </div>
        <div className="card">
          <div className="card-h">
            <h3>{s.hours}</h3>
          </div>
          <div className="sm" style={{ marginBottom: 12 }}>
            {s.hoursSub}
          </div>
          <HoursForm
            days={open as WeekDay[]}
            start={firstWindow?.start ?? "08:00"}
            end={firstWindow?.end ?? "17:00"}
            provisional={bh.provisional === true}
          />
        </div>
      </div>

      <div className="grid g2" style={{ marginBottom: 16 }}>
        <div className="card">
          <div className="card-h">
            <h3>{s.services}</h3>
            <span className="hint">{services.length}</span>
          </div>
          <div className="sm" style={{ marginBottom: 10 }}>
            {s.servicesSub}
          </div>
          <div className="tw">
            <table className="jt">
              <thead>
                <tr>
                  <th>{t.pl2.dash.col.name}</th>
                  <th className="n">{s.questions}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {services.map((x) => (
                  <tr key={x.key}>
                    <td data-l={t.pl2.dash.col.name}>
                      <b>{x.name}</b>
                    </td>
                    <td className="n" data-l={s.questions}>
                      {Array.isArray(x.questions) ? x.questions.length : 0}
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <EditServiceButton
                        serviceKey={x.key}
                        name={x.name}
                        questions={Array.isArray(x.questions) ? x.questions : []}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="card">
          <div className="card-h">
            <h3>{s.zips}</h3>
          </div>
          <div className="sm" style={{ marginBottom: 12 }}>
            {s.zipsSub}
          </div>
          <ZipsForm zips={data.service_zips ?? []} />
        </div>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-h">
          <h3>{t.pl3.links.title}</h3>
        </div>
        <div className="sm" style={{ marginBottom: 8 }}>
          {t.pl3.links.sub}
        </div>
        {!hosts.length ? (
          <div className="sm">{t.pl3.links.none}</div>
        ) : (
          hosts.map((host) => (
            <div key={host}>
              <PublicLinkRow
                title={t.pl3.links.book}
                sub={t.pl3.links.bookSub}
                url={`${base(host)}/book`}
              />
              <PublicLinkRow
                title={t.pl3.links.callback}
                sub={t.pl3.links.callbackSub}
                url={`${base(host)}/callback`}
              />
            </div>
          ))
        )}
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-h">
          <h3>{t.pl3.fin.settings}</h3>
        </div>
        <div className="sm" style={{ marginBottom: 12 }}>
          {t.pl3.fin.settingsSub}
        </div>
        <FinancingPlansForm plans={financingPlans(data.financing)} />
      </div>

      <div className="card">
        <div className="card-h">
          <h3>{s.templates}</h3>
        </div>
        <div className="sm" style={{ marginBottom: 14 }}>
          {s.templatesSub}
        </div>
        <div className="grid g2" style={{ gap: "0 24px" }}>
          {(Object.keys(EDITABLE_TEMPLATES) as EditableTemplate[]).map((key) => (
            <TemplateForm
              key={key}
              templateKey={key}
              label={s.tpl[key]}
              text={templates[key] ?? ""}
              placeholders={EDITABLE_TEMPLATES[key]}
            />
          ))}
          {LOCKED_TEMPLATES.map((key) => (
            <label className="f" key={key}>
              <span>{s.tpl[key]}</span>
              <textarea className="in" rows={3} value={templates[key] ?? ""} readOnly disabled />
              <div className="sm" style={{ marginTop: 5 }}>
                {s.locked}
              </div>
            </label>
          ))}
        </div>
      </div>
    </>
  );
}
