import { Suspense } from "react";
import { ViewLoading } from "@/components/plenum/splash";
import { Icon } from "@/components/plenum/icon";
import { PageHead } from "@/components/plenum/ui";
import { getDictionary } from "@/lib/i18n/server";
import { getPanelContext, isManager, requireRole } from "@/lib/panel/session";
import {
  AUTOMATION_KEYS,
  automationsSchema,
  cadenceSchema,
  isStepEnabled,
  LIVE_AUTOMATIONS,
  LIVE_CADENCE_STEPS,
} from "@/lib/tenant/editable";
import { AutomationCard, CadenceStepRow } from "./automation-parts";

export const metadata = { title: "Automations — Plenum" };

export default function AutomationsPage() {
  return (
    <Suspense fallback={<ViewLoading />}>
      <Automations />
    </Suspense>
  );
}

const TIMING = {
  no_contact_alert: { field: "minutes", min: 5, max: 240 },
  post_visit_followup: { field: "days", min: 1, max: 30 },
  visit_reminder: { field: "hours", min: 1, max: 72 },
  stalled_alert: { field: "days", min: 1, max: 60 },
} as const;

async function Automations() {
  const ctx = await getPanelContext();
  requireRole(ctx, ["owner", "manager"]);
  const { locale, t } = await getDictionary();
  const a = t.pl2.auto;
  const canEdit = isManager(ctx.role);

  const [settingsR, sourcesR, jobsR, alertsR] = await Promise.all([
    ctx.db
      .from("tenant_settings")
      .select("cadence, automations")
      .eq("tenant_id", ctx.tenantId)
      .single(),
    ctx.db
      .from("lead_sources")
      .select("id, name, kind, is_active")
      .eq("tenant_id", ctx.tenantId)
      .order("created_at"),
    ctx.db
      .from("scheduled_jobs")
      .select("id, step_key, status, run_at, updated_at, leads (first_name, last_name)")
      .eq("tenant_id", ctx.tenantId)
      .order("updated_at", { ascending: false })
      .limit(20),
    ctx.db
      .from("staff_alerts")
      .select("id, title, created_at")
      .eq("tenant_id", ctx.tenantId)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);
  for (const r of [settingsR, sourcesR, jobsR, alertsR]) if (r.error) throw r.error;

  const automations = automationsSchema.safeParse(settingsR.data?.automations);
  const auto = automations.success ? automations.data : automationsSchema.parse({});
  const cadenceParsed = cadenceSchema.safeParse(settingsR.data?.cadence);
  const cadence = cadenceParsed.success ? cadenceParsed.data : cadenceSchema.parse({});

  const unit = { minutes: a.min, hours: a.hours, days: a.days };
  const fmt = new Intl.DateTimeFormat(locale === "pt" ? "pt-BR" : "en-US", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: ctx.tenant.timezone,
  });

  type LogRow = { id: string; at: string; what: string; status?: string };
  const stepLabel = (key: string) => (a.steps as Record<string, string>)[key] ?? key;
  const statusLabel = (s: string) =>
    (a.status as Record<string, string>)[s === "scheduled" ? "pending" : s] ?? s;
  const log: LogRow[] = [
    ...(jobsR.data ?? []).map((j) => {
      const lead = j.leads;
      const name = [lead?.first_name, lead?.last_name].filter(Boolean).join(" ") || "—";
      return {
        id: `j-${j.id}`,
        at: j.updated_at,
        what: `${stepLabel(j.step_key)} · ${name}`,
        status: statusLabel(j.status),
      };
    }),
    ...(alertsR.data ?? []).map((x) => ({ id: `a-${x.id}`, at: x.created_at, what: x.title })),
  ]
    .sort((x, y) => y.at.localeCompare(x.at))
    .slice(0, 20);

  return (
    <>
      <PageHead eyebrow={`${t.pl.nav.team} · ${ctx.tenant.name}`} title={a.title} sub={a.sub} />

      <div className="grid g2" style={{ marginBottom: 16 }}>
        {AUTOMATION_KEYS.map((key) => {
          const item = auto[key];
          const timing = key in TIMING ? TIMING[key as keyof typeof TIMING] : undefined;
          return (
            <AutomationCard
              key={key}
              automationKey={key}
              title={a.items[key][0]}
              description={a.items[key][1]}
              on={item.on}
              live={LIVE_AUTOMATIONS.includes(key)}
              canEdit={canEdit}
              timing={
                timing
                  ? {
                      value: (item as Record<string, number | boolean>)[timing.field] as number,
                      unit: unit[timing.field],
                      min: timing.min,
                      max: timing.max,
                    }
                  : undefined
              }
            />
          );
        })}
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-h">
          <h3>{a.cadence}</h3>
        </div>
        <div className="sm" style={{ marginBottom: 12 }}>
          {a.cadenceSub}
        </div>
        {cadence.steps.map((s) => {
          const delayed = s.offset_days !== undefined || (s.offset_minutes ?? 0) > 0;
          return (
            <CadenceStepRow
              key={s.key}
              stepKey={s.key}
              label={stepLabel(s.key)}
              channel={s.channel}
              enabled={isStepEnabled(cadence, s.key)}
              live={(LIVE_CADENCE_STEPS as readonly string[]).includes(s.key)}
              canEdit={canEdit}
              offset={
                delayed
                  ? s.offset_days !== undefined
                    ? { value: s.offset_days, unit: a.offsetDays, max: 30 }
                    : { value: s.offset_minutes ?? 0, unit: a.offsetMin, max: 43200 }
                  : undefined
              }
            />
          );
        })}
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-h">
          <h3>{a.intake}</h3>
        </div>
        <div className="sm" style={{ marginBottom: 12 }}>
          {a.intakeSub}
        </div>
        <div className="grid g3">
          {(sourcesR.data ?? []).map((s) => (
            <div
              key={s.id}
              className="who"
              style={{
                border: "1px solid var(--line)",
                borderRadius: 12,
                padding: "10px 12px",
                gap: 10,
              }}
            >
              <span className="av">
                <Icon name="plug" size={14} />
              </span>
              <div className="grow">
                <b>{s.name}</b>
                <div className="sm">{s.kind.replace("_", " ")}</div>
              </div>
              <span className={s.is_active ? "pill good" : "pill"}>
                {s.is_active ? a.live : "—"}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="card-h">
          <h3>{a.log}</h3>
        </div>
        {log.length ? (
          <div className="tw">
            <table>
              <tbody>
                {log.map((x) => (
                  <tr key={x.id}>
                    <td className="sm" style={{ whiteSpace: "nowrap" }}>
                      {fmt.format(new Date(x.at))}
                    </td>
                    <td>{x.what}</td>
                    <td className="sm">{x.status ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">
            <h4>{a.noLog}</h4>
          </div>
        )}
      </div>
    </>
  );
}
