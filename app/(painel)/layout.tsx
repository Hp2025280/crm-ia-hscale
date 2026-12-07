import { Suspense } from "react";
import { I18nProvider } from "@/components/panel/i18n-provider";
import { RealtimeRefresh } from "@/components/panel/realtime-refresh";
import { Sidebar } from "@/components/panel/sidebar";
import { getDictionary } from "@/lib/i18n/server";
import { getPanelContext } from "@/lib/panel/session";

// The whole panel is per-user and per-request: no static shell to validate.
export const instant = false;

export default function PanelLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<div className="flex-1 bg-background" />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}

async function Shell({ children }: { children: React.ReactNode }) {
  const ctx = await getPanelContext();
  const { locale, t } = await getDictionary();

  const nowIso = new Date().toISOString();
  const [calls, alerts] = await Promise.all([
    ctx.db
      .from("call_tasks")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", ctx.tenantId)
      .in("status", ["pending", "in_progress"])
      .lte("due_at", nowIso),
    ctx.db
      .from("staff_alerts")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", ctx.tenantId)
      .is("acknowledged_at", null),
  ]);

  return (
    <I18nProvider locale={locale} t={t}>
      <div className="flex min-h-screen">
        <Sidebar
          tenantName={ctx.tenant.name}
          displayName={ctx.displayName}
          role={ctx.role}
          aiEnabled={ctx.tenant.aiEnabled}
          counts={{ today: (calls.count ?? 0) + (alerts.count ?? 0) }}
        />
        <main className="min-w-0 flex-1 px-8 py-7">{children}</main>
      </div>
      <RealtimeRefresh tenantId={ctx.tenantId} />
    </I18nProvider>
  );
}
