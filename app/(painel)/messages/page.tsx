import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { ViewLoading } from "@/components/plenum/splash";
import { avatarClass, initials, PageHead } from "@/components/plenum/ui";
import { getDictionary } from "@/lib/i18n/server";
import { formatDateTime, formatPhone, label, leadName, timeAgo } from "@/lib/panel/format";
import { getPanelContext, requireRole } from "@/lib/panel/session";
import { ConversationPanel } from "./conversation-panel";
import { MessageSearch } from "./search";

export const metadata = { title: "Messages — Plenum" };

const QUICK = ["day0_followup", "day3_check_in", "day7_close"] as const;

export default function MessagesPage({ searchParams }: PageProps<"/messages">) {
  return (
    <Suspense fallback={<ViewLoading />}>
      <Messages searchParams={searchParams} />
    </Suspense>
  );
}

function one(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

async function Messages({
  searchParams,
}: {
  searchParams: PageProps<"/messages">["searchParams"];
}) {
  const ctx = await getPanelContext();
  requireRole(ctx, ["owner", "manager", "sales", "office"]);
  const { locale, t } = await getDictionary();
  const params = await searchParams;
  const q = one(params.q).slice(0, 80);
  const selected = z.uuid().safeParse(one(params.lead)).success ? one(params.lead) : null;

  const { data: convs, error } = await ctx.db
    .from("conversations")
    .select("lead_id, state, last_message_at, leads (id, first_name, last_name, phone)")
    .eq("tenant_id", ctx.tenantId)
    .not("last_message_at", "is", null)
    .order("last_message_at", { ascending: false })
    .limit(200);
  if (error) throw error;

  const leadIds = convs.map((c) => c.lead_id);
  const [lastMessages, openHandoffs] = await Promise.all([
    leadIds.length
      ? ctx.db
          .from("messages")
          .select("lead_id, direction, body, created_at")
          .eq("tenant_id", ctx.tenantId)
          .in("lead_id", leadIds)
          .order("created_at", { ascending: false })
          .limit(1000)
      : Promise.resolve({ data: [], error: null }),
    ctx.db.from("handoffs").select("lead_id").eq("tenant_id", ctx.tenantId).is("resolved_at", null),
  ]);
  if (lastMessages.error) throw lastMessages.error;
  if (openHandoffs.error) throw openHandoffs.error;
  const last = new Map<string, { direction: string; body: string }>();
  for (const m of lastMessages.data ?? []) if (!last.has(m.lead_id)) last.set(m.lead_id, m);
  const waiting = new Set((openHandoffs.data ?? []).map((h) => h.lead_id));

  const term = q.toLowerCase();
  const digits = q.replace(/\D/g, "");
  const rows = convs.filter((c) => {
    if (!c.leads) return false;
    if (!q) return true;
    const name = leadName(c.leads).toLowerCase();
    return name.includes(term) || (digits.length >= 3 && c.leads.phone.includes(digits));
  });

  const now = new Date();
  const href = (id: string) =>
    `/messages?${new URLSearchParams({ ...(q ? { q } : {}), lead: id })}`;

  return (
    <>
      <PageHead
        eyebrow={`${t.pl.msgs.eyebrow} · ${ctx.tenant.name}`}
        title={t.pl.nav.messages}
        sub={t.pl.msgs.sub}
      />
      <div className={selected ? "msgs sel" : "msgs"}>
        <div className="mlist card">
          <MessageSearch defaultValue={q} placeholder={t.pl.msgs.search} />
          {rows.length === 0 && (
            <div className="sm" style={{ padding: 10 }}>
              {t.pl.msgs.empty}
            </div>
          )}
          {rows.map((c) => {
            const lead = c.leads!;
            const name = leadName(lead);
            const m = last.get(c.lead_id);
            const unread = waiting.has(c.lead_id) || m?.direction === "inbound";
            return (
              <Link
                key={c.lead_id}
                href={href(c.lead_id)}
                scroll={false}
                className={selected === c.lead_id ? "mrow on" : "mrow"}
              >
                <span className={`av ${avatarClass(lead.id)}`}>{initials(name)}</span>
                <span className="mt">
                  <b>{name}</b>
                  <small>{m?.body ?? ""}</small>
                </span>
                <span className="mm">
                  {c.last_message_at ? timeAgo(c.last_message_at, t, now) : ""}
                  {unread && <i className="dot" />}
                </span>
              </Link>
            );
          })}
        </div>
        {selected ? (
          <Suspense
            fallback={
              <div className="mthread card">
                <div className="empty">
                  <h4>{t.common.loading}</h4>
                </div>
              </div>
            }
          >
            <Thread leadId={selected} ctx={ctx} dict={{ locale, t }} />
          </Suspense>
        ) : (
          <div className="mthread card">
            <div className="empty">
              <h4>{t.pl.msgs.select}</h4>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

type Ctx = Awaited<ReturnType<typeof getPanelContext>>;
type Dict = Awaited<ReturnType<typeof getDictionary>>;

async function Thread({ leadId, ctx, dict }: { leadId: string; ctx: Ctx; dict: Dict }) {
  const { locale, t } = dict;
  const tz = ctx.tenant.timezone;
  const { data: lead, error: leadError } = await ctx.db
    .from("leads")
    .select("id, first_name, last_name, phone, service_type")
    .eq("tenant_id", ctx.tenantId)
    .eq("id", leadId)
    .maybeSingle();
  if (leadError) throw leadError;
  if (!lead) {
    return (
      <div className="mthread card">
        <div className="empty">
          <h4>{t.pl.msgs.select}</h4>
        </div>
      </div>
    );
  }
  const [conversation, messages, handoffs, optOut, settings] = await Promise.all([
    ctx.db
      .from("conversations")
      .select("state")
      .eq("tenant_id", ctx.tenantId)
      .eq("lead_id", leadId)
      .maybeSingle(),
    ctx.db
      .from("messages")
      .select("id, direction, sender_type, body, status, blocked_reason, created_at")
      .eq("tenant_id", ctx.tenantId)
      .eq("lead_id", leadId)
      .order("created_at", { ascending: false })
      .limit(300),
    ctx.db
      .from("handoffs")
      .select("id, reason, summary, created_at")
      .eq("tenant_id", ctx.tenantId)
      .eq("lead_id", leadId)
      .is("resolved_at", null)
      .order("created_at"),
    ctx.db
      .from("opt_outs")
      .select("id")
      .eq("tenant_id", ctx.tenantId)
      .eq("phone", lead.phone)
      .eq("channel", "sms")
      .is("revoked_at", null)
      .limit(1),
    ctx.db.from("tenant_settings").select("templates").eq("tenant_id", ctx.tenantId).maybeSingle(),
  ]);
  for (const r of [conversation, messages, handoffs, optOut, settings]) if (r.error) throw r.error;

  const templates = (settings.data?.templates ?? {}) as Record<string, unknown>;
  const quick = QUICK.flatMap((key) => {
    const text = templates[key];
    if (typeof text !== "string" || !text) return [];
    return [
      {
        key,
        label: t.pl.msgs.tpl[key],
        text: text.replaceAll("{first_name}", lead.first_name ?? "").replace(/\s+,/g, ","),
      },
    ];
  });

  return (
    <ConversationPanel
      key={leadId}
      leadId={lead.id}
      name={leadName(lead)}
      phone={lead.phone}
      phoneLabel={formatPhone(lead.phone)}
      service={label(t.service, lead.service_type)}
      state={conversation.data?.state ?? "ai_active"}
      optedOut={(optOut.data?.length ?? 0) > 0 || conversation.data?.state === "opted_out"}
      quick={quick}
      handoffs={(handoffs.data ?? []).map((h) => ({
        id: h.id,
        reason: label(t.handoffReason, h.reason),
        emergency: h.reason === "emergency",
        summary: h.summary,
        at: formatDateTime(h.created_at, tz, locale),
      }))}
      messages={(messages.data ?? []).reverse().map((m) => ({
        id: m.id,
        direction: m.direction,
        senderType: m.sender_type,
        body: m.body,
        status: m.status,
        blockedReason: m.blocked_reason,
        at: formatDateTime(m.created_at, tz, locale),
      }))}
    />
  );
}
