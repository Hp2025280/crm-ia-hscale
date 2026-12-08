import "../plenum.css";
import { Suspense } from "react";
import { I18nProvider } from "@/components/panel/i18n-provider";
import { RealtimeRefresh } from "@/components/panel/realtime-refresh";
import { Shell } from "@/components/plenum/shell";
import { Splash } from "@/components/plenum/splash";
import { getDictionary } from "@/lib/i18n/server";
import { timeAgo } from "@/lib/panel/format";
import { getPanelContext } from "@/lib/panel/session";

// The whole panel is per-user and per-request: no static shell to validate.
export const instant = false;

export default function PanelLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="pl">
      <Suspense fallback={<Splash />}>
        <PanelShell>{children}</PanelShell>
      </Suspense>
    </div>
  );
}

async function PanelShell({ children }: { children: React.ReactNode }) {
  const ctx = await getPanelContext();
  const { locale, t } = await getDictionary();

  const [newLeads, waiting, alerts] = await Promise.all([
    ctx.db
      .from("leads")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", ctx.tenantId)
      .eq("stage", "new"),
    ctx.db
      .from("handoffs")
      .select("lead_id", { count: "exact", head: true })
      .eq("tenant_id", ctx.tenantId)
      .is("resolved_at", null),
    ctx.db
      .from("staff_alerts")
      .select("id, kind, title, lead_id, created_at")
      .eq("tenant_id", ctx.tenantId)
      .is("acknowledged_at", null)
      .order("created_at", { ascending: false })
      .limit(30),
  ]);

  const now = new Date();
  return (
    <I18nProvider locale={locale} t={t}>
      <Shell
        tenantName={ctx.tenant.name}
        displayName={ctx.displayName}
        email={ctx.email}
        userId={ctx.userId}
        role={ctx.role}
        aiEnabled={ctx.tenant.aiEnabled}
        counts={{ newLeads: newLeads.count ?? 0, waiting: waiting.count ?? 0 }}
        alerts={(alerts.data ?? []).map((a) => ({
          id: a.id,
          kind: a.kind,
          title: a.title,
          leadId: a.lead_id,
          ago: timeAgo(a.created_at, t, now),
        }))}
      >
        {children}
      </Shell>
      <RealtimeRefresh tenantId={ctx.tenantId} />
    </I18nProvider>
  );
}
