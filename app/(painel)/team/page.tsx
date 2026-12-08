import { Suspense } from "react";
import { ViewLoading } from "@/components/plenum/splash";
import { Av, money, PageHead } from "@/components/plenum/ui";
import { createSupabaseAdminClient } from "@/lib/db/admin";
import { getDictionary } from "@/lib/i18n/server";
import { ROLES } from "@/lib/leads/stages";
import { formatPhone } from "@/lib/panel/format";
import { getPanelContext, requireRole } from "@/lib/panel/session";
import { EditMemberButton, InviteButton } from "./team-parts";

export const metadata = { title: "Team — Plenum" };

export default function TeamPage() {
  return (
    <Suspense fallback={<ViewLoading />}>
      <Team />
    </Suspense>
  );
}

async function Team() {
  const ctx = await getPanelContext();
  requireRole(ctx, ["owner", "manager", "sales", "office"]);
  const { t } = await getDictionary();
  const since = thirtyDaysAgoIso();

  const [members, leads, visits] = await Promise.all([
    ctx.db
      .from("memberships")
      .select("id, user_id, role, display_name, alert_phone, receives_alerts")
      .eq("tenant_id", ctx.tenantId)
      .order("created_at"),
    ctx.db
      .from("leads")
      .select("assigned_user_id, stage, deal_value_cents")
      .eq("tenant_id", ctx.tenantId)
      .gte("created_at", since)
      .not("assigned_user_id", "is", null)
      .limit(5000),
    ctx.db
      .from("appointment_requests")
      .select("technician_user_id")
      .eq("tenant_id", ctx.tenantId)
      .eq("status", "completed")
      .gte("confirmed_start", since)
      .not("technician_user_id", "is", null)
      .limit(5000),
  ]);
  for (const r of [members, leads, visits]) if (r.error) throw r.error;

  // Emails live in auth.users (not exposed to the panel); look up only this company's members.
  const admin = createSupabaseAdminClient();
  const emails = new Map<string, string>();
  await Promise.all(
    (members.data ?? []).map(async (m) => {
      const { data } = await admin.auth.admin.getUserById(m.user_id);
      if (data.user?.email) emails.set(m.user_id, data.user.email);
    }),
  );
  const isOwner = ctx.role === "owner";

  const stats = (userId: string) => {
    const mine = (leads.data ?? []).filter((l) => l.assigned_user_id === userId);
    const won = mine.filter((l) => l.stage === "won");
    const closed = mine.filter((l) => l.stage === "won" || l.stage === "lost").length;
    return {
      total: mine.length,
      rate: closed ? `${((won.length / closed) * 100).toFixed(1)}%` : "0%",
      revenue: won.reduce((a, l) => a + (l.deal_value_cents ?? 0), 0),
      visits: (visits.data ?? []).filter((v) => v.technician_user_id === userId).length,
    };
  };

  const big = { font: "700 20px var(--fd)" } as const;

  return (
    <>
      <PageHead
        eyebrow={`${t.pl.team.eyebrow} · ${ctx.tenant.name}`}
        title={t.team.title}
        sub={t.pl.team.sub}
      >
        {isOwner && <InviteButton />}
      </PageHead>
      {!isOwner && (
        <div className="callout" style={{ marginBottom: 14 }}>
          {t.team.ownerOnly}
        </div>
      )}

      <div className="grid g3" style={{ marginBottom: 16 }}>
        {(members.data ?? []).map((m) => {
          const s = stats(m.user_id);
          const tech = m.role === "tech";
          const isSelf = m.user_id === ctx.userId;
          return (
            <div className="card" key={m.id}>
              <div className="who" style={{ gap: 12, marginBottom: 12 }}>
                <Av name={m.display_name} id={m.user_id} size={44} />
                <div className="grow" style={{ minWidth: 0, flex: 1 }}>
                  <b style={{ font: "600 16px var(--fd)" }}>
                    {m.display_name}
                    {isSelf && <span className="sm"> ({t.team.you})</span>}
                  </b>
                  <div className="sm">
                    {[emails.get(m.user_id), m.alert_phone ? formatPhone(m.alert_phone) : null]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </div>
                <span className={m.role === "owner" ? "pill good" : "pill"}>
                  {t.team.roles[m.role as keyof typeof t.team.roles] ?? m.role}
                </span>
              </div>
              {m.receives_alerts && (
                <div className="chips" style={{ margin: "-4px 0 12px" }}>
                  <span className="pill info">{t.pl.team.alerts}</span>
                </div>
              )}
              <div className="grid g3" style={{ gap: 8, textAlign: "center" }}>
                <div>
                  <b style={big}>{tech ? s.visits : s.total}</b>
                  <div className="sm">{tech ? t.pl.team.visits30 : t.pl.team.leads30}</div>
                </div>
                <div>
                  <b style={big}>{tech ? "—" : s.rate}</b>
                  <div className="sm">{t.pl.team.closeRate}</div>
                </div>
                <div>
                  <b style={big}>{tech ? "—" : money(s.revenue)}</b>
                  <div className="sm">{t.pl.team.revenue}</div>
                </div>
              </div>
              {(isOwner || isSelf) && (
                <div className="acts" style={{ marginTop: 14 }}>
                  <EditMemberButton
                    membershipId={m.id}
                    canChangeRole={isOwner}
                    values={{
                      displayName: m.display_name,
                      role: m.role,
                      alertPhone: m.alert_phone ? formatPhone(m.alert_phone) : "",
                      receivesAlerts: m.receives_alerts,
                    }}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>

      <section className="card">
        <div className="card-h">
          <h3>{t.pl.team.access}</h3>
        </div>
        {ROLES.map((r) => (
          <div className="li" key={r}>
            <span className="pill" style={{ minWidth: 96, justifyContent: "center" }}>
              {t.team.roles[r]}
            </span>
            <div className="grow sm">{t.pl.team.accessHint[r]}</div>
          </div>
        ))}
      </section>
    </>
  );
}

function thirtyDaysAgoIso(): string {
  return new Date(Date.now() - 30 * 86_400_000).toISOString();
}
