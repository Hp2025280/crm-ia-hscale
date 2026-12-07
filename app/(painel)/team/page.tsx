import Link from "next/link";
import { Suspense } from "react";
import { PageHeader, PageSkeleton, Section } from "@/components/panel/ui";
import { createSupabaseAdminClient } from "@/lib/db/admin";
import { getDictionary } from "@/lib/i18n/server";
import { formatPhone } from "@/lib/panel/format";
import { getPanelContext } from "@/lib/panel/session";
import { InviteForm } from "./invite-form";
import { MemberRow } from "./member-row";

export const metadata = { title: "Team — H SCALE" };

export default function TeamPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Team />
    </Suspense>
  );
}

async function Team() {
  const ctx = await getPanelContext();
  const { t } = await getDictionary();
  const { data: members, error } = await ctx.db
    .from("memberships")
    .select("id, user_id, role, display_name, alert_phone, receives_alerts")
    .eq("tenant_id", ctx.tenantId)
    .order("created_at");
  if (error) throw error;

  // Emails live in auth.users (not exposed to the panel); look up only this company's members.
  const admin = createSupabaseAdminClient();
  const emails = new Map<string, string>();
  await Promise.all(
    (members ?? []).map(async (m) => {
      const { data } = await admin.auth.admin.getUserById(m.user_id);
      if (data.user?.email) emails.set(m.user_id, data.user.email);
    }),
  );
  const isOwner = ctx.role === "owner";

  return (
    <>
      <PageHeader title={t.team.title}>
        <Link href="/account/password" className="text-sm font-medium text-brand hover:underline">
          {t.account.change}
        </Link>
      </PageHeader>
      <div className="space-y-5">
        <Section title={t.team.title} count={members?.length}>
          {!isOwner && <p className="mb-3 text-sm text-muted-foreground">{t.team.ownerOnly}</p>}
          <div className="divide-y divide-border">
            {(members ?? []).map((m) => (
              <MemberRow
                key={m.id}
                membershipId={m.id}
                email={emails.get(m.user_id) ?? ""}
                isSelf={m.user_id === ctx.userId}
                canEdit={isOwner || m.user_id === ctx.userId}
                canChangeRole={isOwner}
                values={{
                  displayName: m.display_name,
                  role: m.role,
                  alertPhone: m.alert_phone ? formatPhone(m.alert_phone) : "",
                  receivesAlerts: m.receives_alerts,
                }}
              />
            ))}
          </div>
        </Section>
        {isOwner && (
          <Section title={t.team.invite}>
            <InviteForm />
          </Section>
        )}
      </div>
    </>
  );
}
