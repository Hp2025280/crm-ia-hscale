import Link from "next/link";
import { Icon, type IconName } from "@/components/plenum/icon";
import { money, Pill, StagePill, URGENCY_PILL } from "@/components/plenum/ui";
import type { Locale } from "@/lib/i18n/dictionaries";
import { PUBLIC_TEXT } from "@/lib/i18n/public";
import { getDictionary } from "@/lib/i18n/server";
import { formatDateTime, formatDay, formatPhone, label, leadName } from "@/lib/panel/format";
import { spamSignalsOf } from "@/lib/leads/spam";
import { getPanelContext } from "@/lib/panel/session";
import { emptyQuote, financingPlans, quoteOptionsSchema } from "@/lib/recovery/rules";
import { CloseButton, DrawerFrame, LeadFields, NoteBox, OutcomeButtons } from "./drawer-parts";
import { FinancingButton } from "./financing";
import { QuoteEditor } from "./quote";

type Dict = Awaited<ReturnType<typeof getDictionary>>["t"];

/** Plenum's lead drawer, opened with ?lead=<id> on the leads page. */
export async function LeadDrawer({ id, closeHref }: { id: string; closeHref: string }) {
  const ctx = await getPanelContext();
  const { locale, t } = await getDictionary();
  const tz = ctx.tenant.timezone;

  const { data: lead, error } = await ctx.db
    .from("leads")
    .select("*")
    .eq("tenant_id", ctx.tenantId)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!lead) return null;

  const [
    conversation,
    messages,
    events,
    calls,
    consents,
    optOut,
    visits,
    source,
    attributions,
    uploads,
    members,
    quote,
    settings,
  ] = await Promise.all([
    ctx.db
      .from("conversations")
      .select("state")
      .eq("tenant_id", ctx.tenantId)
      .eq("lead_id", id)
      .maybeSingle(),
    ctx.db
      .from("messages")
      .select("id, direction, body, created_at")
      .eq("tenant_id", ctx.tenantId)
      .eq("lead_id", id)
      .order("created_at", { ascending: false })
      .limit(4),
    ctx.db
      .from("pipeline_events")
      .select("id, type, from_value, to_value, actor_type, data, created_at")
      .eq("tenant_id", ctx.tenantId)
      .eq("lead_id", id)
      .order("created_at", { ascending: false })
      .limit(100),
    ctx.db
      .from("call_tasks")
      .select("id, kind, status, due_at, outcome, ended_at")
      .eq("tenant_id", ctx.tenantId)
      .eq("lead_id", id)
      .order("due_at", { ascending: false })
      .limit(20),
    ctx.db
      .from("consents")
      .select("id, channels, consent_text_version, captured_at")
      .eq("tenant_id", ctx.tenantId)
      .eq("lead_id", id)
      .order("captured_at", { ascending: false }),
    ctx.db
      .from("opt_outs")
      .select("id")
      .eq("tenant_id", ctx.tenantId)
      .eq("phone", lead.phone)
      .eq("channel", "sms")
      .is("revoked_at", null)
      .limit(1),
    ctx.db
      .from("appointment_requests")
      .select("id, status, preferred_date, preferred_period, confirmed_start, technician_name")
      .eq("tenant_id", ctx.tenantId)
      .eq("lead_id", id)
      .order("created_at", { ascending: false })
      .limit(5),
    ctx.db
      .from("lead_sources")
      .select("name")
      .eq("tenant_id", ctx.tenantId)
      .eq("id", lead.source_id ?? "00000000-0000-0000-0000-000000000000")
      .maybeSingle(),
    ctx.db
      .from("lead_attributions")
      .select(
        "id, gclid, gbraid, wbraid, utm_source, utm_medium, utm_campaign, utm_term, created_at",
      )
      .eq("tenant_id", ctx.tenantId)
      .eq("lead_id", id)
      .order("created_at", { ascending: false })
      .limit(3),
    ctx.db
      .from("ad_conversion_uploads")
      .select("id, conversion, status, value_cents")
      .eq("tenant_id", ctx.tenantId)
      .eq("lead_id", id)
      .order("occurred_at"),
    ctx.db
      .from("memberships")
      .select("user_id, display_name")
      .eq("tenant_id", ctx.tenantId)
      .order("display_name"),
    ctx.db
      .from("lead_quotes")
      .select("options")
      .eq("tenant_id", ctx.tenantId)
      .eq("lead_id", id)
      .maybeSingle(),
    ctx.db.from("tenant_settings").select("financing").eq("tenant_id", ctx.tenantId).maybeSingle(),
  ]);
  for (const r of [
    conversation,
    messages,
    events,
    calls,
    consents,
    optOut,
    visits,
    source,
    attributions,
    uploads,
    members,
    quote,
    settings,
  ]) {
    if (r.error) throw r.error;
  }

  const name = leadName(lead, formatPhone(lead.phone));
  const optedOut = (optOut.data?.length ?? 0) > 0 || conversation.data?.state === "opted_out";
  const temp = URGENCY_PILL[lead.urgency];
  const spamSignals = spamSignalsOf(lead.qualification);
  const formMessage = (lead.qualification as { form_message?: unknown } | null)?.form_message;
  const answers = Object.entries(
    (lead.qualification as { answers?: Record<string, unknown> } | null)?.answers ?? {},
  );
  const plans = financingPlans(settings.data?.financing);
  const storedQuote = quoteOptionsSchema.safeParse(quote.data?.options);
  const quoteOpts = storedQuote.success ? storedQuote.data : null;
  const pricedOpts = quoteOpts?.filter((o) => o.price_cents > 0) ?? [];
  const firstContactMin = lead.first_human_attempt_at
    ? Math.round(
        (new Date(lead.first_human_attempt_at).getTime() - new Date(lead.created_at).getTime()) /
          60_000,
      )
    : null;

  return (
    <DrawerFrame closeHref={closeHref} label={name}>
      <div className="hd">
        <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
          <div>
            <h3>{name}</h3>
            <div className="sm" style={{ marginTop: 3 }}>
              {[label(t.service, lead.service_type), source.data?.name].filter(Boolean).join(" · ")}
            </div>
          </div>
          <CloseButton closeHref={closeHref} />
        </div>
        <div className="chips" style={{ marginTop: 10 }}>
          <StagePill stage={lead.stage} label={label(t.stage, lead.stage)} />
          {temp && (
            <Pill tone={temp} icon={temp === "hot" ? "flame" : undefined}>
              {label(t.urgency, lead.urgency)}
            </Pill>
          )}
          {lead.deal_value_cents !== null && (
            <Pill tone="good">{money(lead.deal_value_cents)}</Pill>
          )}
          {conversation.data && (
            <Pill tone={conversation.data.state === "human_control" ? "warn" : "info"}>
              {label(t.conversationState, conversation.data.state)}
            </Pill>
          )}
          {optedOut && <Pill tone="bad">{t.conversationState.opted_out}</Pill>}
          {spamSignals.map((s) => (
            <Pill key={s} tone="bad">
              {t.pl.drawer.spam[s]}
            </Pill>
          ))}
        </div>
        {spamSignals.length > 0 && (
          <div className="sm" style={{ marginTop: 6 }}>
            {t.pl.drawer.spam.note}
          </div>
        )}
        <div className="acts" style={{ marginTop: 12 }}>
          <a className="btn sm p" href={`tel:${lead.phone}`}>
            <Icon name="phone" size={14} />
            {t.pl.drawer.call}
          </a>
          <Link className="btn sm" href={`/messages?lead=${lead.id}`}>
            <Icon name="sms" size={14} />
            {t.pl.drawer.openConversation}
          </Link>
          <OutcomeButtons
            leadId={lead.id}
            name={name}
            valueCents={lead.deal_value_cents}
            stage={lead.stage}
          />
        </div>
      </div>

      <div className="bd">
        {optedOut && (
          <div className="callout">
            <Icon name="alert" />
            {t.lead.optedOut}
          </div>
        )}
        <div className="kv">
          <div>
            <label>{t.pl.drawer.entered}</label>
            {formatDateTime(lead.created_at, tz, locale)}
          </div>
          <div>
            <label>{t.pl.drawer.firstContact}</label>
            {firstContactMin === null ? (
              <span style={{ color: "var(--bad)", fontWeight: 600 }}>{t.pl.drawer.noContact}</span>
            ) : (
              <span style={{ fontWeight: 600 }}>
                {firstContactMin < 60
                  ? `${firstContactMin} min`
                  : `${Math.round(firstContactMin / 60)} h`}
              </span>
            )}
          </div>
        </div>

        <LeadFields
          leadId={lead.id}
          owners={(members.data ?? []).map((m) => ({ id: m.user_id, name: m.display_name }))}
          phoneBlock={
            <div style={{ display: "flex", gap: 12, minHeight: 38, alignItems: "center" }}>
              <a className="tel" href={`tel:${lead.phone}`}>
                <Icon name="phone" size={13} />
                {formatPhone(lead.phone)}
              </a>
            </div>
          }
          values={{
            first_name: lead.first_name ?? "",
            last_name: lead.last_name ?? "",
            email: lead.email ?? "",
            address_line1: lead.address_line1 ?? "",
            address_line2: lead.address_line2 ?? "",
            city: lead.city ?? "",
            state: lead.state ?? "",
            zip: lead.zip ?? "",
            service_type: lead.service_type,
            urgency: lead.urgency,
            property_type: lead.property_type,
            stage: lead.stage,
            lost_reason: lead.lost_reason ?? "",
            notes: lead.notes,
            deal_value:
              lead.deal_value_cents === null ? "" : (lead.deal_value_cents / 100).toFixed(2),
            assigned_user_id: lead.assigned_user_id ?? "",
          }}
        />

        <div>
          <h4>{t.pl.drawer.messages}</h4>
          {!messages.data?.length ? (
            <div className="sm">{t.pl.drawer.noMessages}</div>
          ) : (
            <div className="mini-msgs">
              {[...messages.data].reverse().map((m) => (
                <div key={m.id} className={m.direction === "inbound" ? "bub in" : "bub out"}>
                  <div>{m.body}</div>
                  <small>{formatDateTime(m.created_at, tz, locale)}</small>
                </div>
              ))}
            </div>
          )}
          <div className="acts" style={{ marginTop: 8 }}>
            <Link className="btn sm p" href={`/messages?lead=${lead.id}`}>
              <Icon name="sms" size={14} />
              {t.pl.drawer.openConversation}
            </Link>
            <FinancingButton plans={plans} amountCents={lead.deal_value_cents} />
          </div>
        </div>

        {ctx.role === "owner" ? (
          <QuoteEditor
            key={lead.id}
            leadId={lead.id}
            initial={quoteOpts ?? emptyQuote(locale)}
            plans={plans}
          />
        ) : pricedOpts.length > 0 ? (
          <div>
            <h4>{t.pl3.quote.readTitle}</h4>
            {pricedOpts.map((o, i) => (
              <div className="li" key={i}>
                <div className="grow">
                  <b>{o.name}</b>
                  {o.desc && <div className="sm">{o.desc}</div>}
                </div>
                <b>{money(o.price_cents)}</b>
                {o.chosen && <Pill tone="good">{t.pl3.quote.chosen}</Pill>}
              </div>
            ))}
          </div>
        ) : (
          ["visited", "estimate", "recovery"].includes(lead.stage) && (
            <div>
              <h4>{t.pl3.quote.readTitle}</h4>
              <div className="sm">{t.pl3.quote.notBuilt}</div>
            </div>
          )
        )}

        <div>
          <h4>{t.pl.drawer.visits}</h4>
          {!visits.data?.length ? (
            <div className="sm">{t.pl.drawer.noVisits}</div>
          ) : (
            visits.data.map((v) => (
              <div className="li" key={v.id}>
                <div className="grow">
                  <b>
                    {v.confirmed_start
                      ? formatDateTime(v.confirmed_start, tz, locale)
                      : `${v.preferred_date ? formatDay(v.preferred_date, locale) : ""} ${label(t.schedule.period, v.preferred_period)}`}
                  </b>
                  {v.technician_name && <div className="sm">{v.technician_name}</div>}
                </div>
                <Pill
                  tone={
                    v.status === "confirmed"
                      ? "good"
                      : v.status === "requested"
                        ? "warn"
                        : undefined
                  }
                >
                  {label(t.schedule.status, v.status)}
                </Pill>
              </div>
            ))
          )}
        </div>

        {(calls.data?.length ?? 0) > 0 && (
          <div>
            <h4>{t.pl.drawer.calls}</h4>
            {calls.data!.map((c) => (
              <div className="li" key={c.id}>
                <div className="grow">
                  <b>{label(t.callKind, c.kind)}</b>
                  <div className="sm">{formatDateTime(c.ended_at ?? c.due_at, tz, locale)}</div>
                </div>
                {c.outcome ? (
                  <Pill>{label(t.outcome, c.outcome)}</Pill>
                ) : (
                  c.status !== "cancelled" && <Pill tone="info">{t.today.due}</Pill>
                )}
              </div>
            ))}
          </div>
        )}

        {typeof formMessage === "string" && formMessage !== "" && (
          <div>
            <h4>{t.pl.drawer.formMessage}</h4>
            <div className="sm" style={{ whiteSpace: "pre-wrap" }}>
              {formMessage}
            </div>
          </div>
        )}

        {answers.length > 0 && (
          <div>
            <h4>{t.pl.drawer.qualification}</h4>
            <div className="kv">
              {answers.map(([q, a]) => (
                <div key={q}>
                  <label>{q}</label>
                  {String(a)}
                </div>
              ))}
            </div>
          </div>
        )}

        {((attributions.data?.length ?? 0) > 0 || (uploads.data?.length ?? 0) > 0) && (
          <div>
            <h4>{t.pl.drawer.origin}</h4>
            {attributions.data?.map((a) => (
              <div className="li" key={a.id}>
                <div className="grow">
                  <b>
                    {[a.utm_source, a.utm_medium].filter(Boolean).join(" / ") || t.lead.direct}
                    {a.utm_campaign && ` · ${a.utm_campaign}`}
                  </b>
                  <div className="sm">
                    {a.gclid || a.gbraid || a.wbraid ? t.lead.adClick : t.lead.noAdClick}
                    {a.utm_term && ` · ${a.utm_term}`} · {formatDateTime(a.created_at, tz, locale)}
                  </div>
                </div>
              </div>
            ))}
            {(uploads.data?.length ?? 0) > 0 && (
              <div className="chips" style={{ marginTop: 8 }}>
                {uploads.data!.map((u) => (
                  <Pill
                    key={u.id}
                    tone={u.status === "sent" ? "good" : u.status === "failed" ? "bad" : "info"}
                  >
                    {label(t.conversion, u.conversion)}
                    {u.value_cents !== null && ` ${money(u.value_cents)}`} ·{" "}
                    {label(t.uploadStatus, u.status)}
                  </Pill>
                ))}
              </div>
            )}
          </div>
        )}

        <div>
          <h4>{t.pl.drawer.consent}</h4>
          {!consents.data?.length ? (
            <div className="sm">{t.lead.noConsent}</div>
          ) : (
            consents.data.map((c) => (
              <div className="sm" key={c.id}>
                {c.channels.join(" + ").toUpperCase()} · {c.consent_text_version} ·{" "}
                {formatDateTime(c.captured_at, tz, locale)}
              </div>
            ))
          )}
        </div>

        <div>
          <h4>{t.pl.drawer.history}</h4>
          <NoteBox leadId={lead.id} />
          <div className="tl">
            {events.data?.map((e) => (
              <div className="it" key={e.id}>
                <div className="ic">
                  <Icon name={eventIcon(e.type)} size={12} />
                </div>
                <div className="tx">
                  {e.type === "note" ? (
                    <>
                      <b>{t.event.note}:</b>{" "}
                      {String((e.data as { text?: string } | null)?.text ?? "")}
                    </>
                  ) : (
                    <>
                      {label(t.event, e.type)}
                      {describeChange(e, t, locale)}
                    </>
                  )}
                  <small>
                    {label(t.actor, e.actor_type)} · {formatDateTime(e.created_at, tz, locale)}
                  </small>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </DrawerFrame>
  );
}

function eventIcon(type: string): IconName {
  if (type === "lead_created") return "plus";
  if (type === "note") return "note";
  if (type.startsWith("call")) return "phone";
  if (type.startsWith("appointment")) return "cal";
  if (type === "emergency_detected") return "alert";
  if (type === "stage_changed") return "r";
  return "chat";
}

function describeChange(
  e: { type: string; from_value: string | null; to_value: string | null },
  t: Dict,
  locale: Locale,
): string {
  if (!e.to_value) return "";
  const map: Record<string, string> =
    e.type === "stage_changed"
      ? t.stage
      : e.type === "conversation_state_changed"
        ? t.conversationState
        : e.type === "call_completed"
          ? t.outcome
          : e.type === "callback_requested"
            ? PUBLIC_TEXT[locale].whenOpt
            : e.type === "visit_report"
              ? t.pl3.rp.outcomes
              : e.type === "appointment_status_changed"
                ? t.schedule.status
                : {};
  const to = map[e.to_value] ?? e.to_value;
  const from = e.from_value ? (map[e.from_value] ?? e.from_value) : null;
  return from ? `: ${from} → ${to}` : `: ${to}`;
}
