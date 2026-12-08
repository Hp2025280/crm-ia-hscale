"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  giveBackToAi,
  resolveHandoffs,
  sendHumanMessage,
  takeOver,
} from "@/app/(painel)/_actions/conversation";
import { useI18n } from "@/components/panel/i18n-provider";
import { Icon } from "@/components/plenum/icon";
import { MAX_HUMAN_SMS_CHARS } from "@/lib/panel/limits";

type Message = {
  id: string;
  direction: string;
  senderType: string;
  body: string;
  status: string;
  blockedReason: string | null;
  at: string;
};

type Props = {
  leadId: string;
  name: string;
  phone: string;
  phoneLabel: string;
  service: string;
  state: string;
  optedOut: boolean;
  handoffs: { id: string; reason: string; emergency: boolean; summary: string; at: string }[];
  messages: Message[];
  /** Approved follow-up texts from the company's templates, already filled in. */
  quick: { key: string; label: string; text: string }[];
};

/**
 * Plenum's conversation thread. Sending goes through the single send gate (server action →
 * lib/sms/send.ts) and takes the conversation over from the AI.
 */
export function ConversationPanel(p: Props) {
  const { t } = useI18n();
  const [pending, startTransition] = useTransition();
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  // One key per message being typed: retries of the same message are deduplicated.
  const [clientKey, setClientKey] = useState(() => crypto.randomUUID());
  const thread = useRef<HTMLDivElement>(null);

  // Keep the newest message in view inside the thread (without scrolling the page).
  useEffect(() => {
    const el = thread.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [p.messages.length]);

  const send = () =>
    startTransition(async () => {
      setError(null);
      const result = await sendHumanMessage(p.leadId, draft, clientKey).catch(() => null);
      if (result?.ok) {
        setDraft("");
        setClientKey(crypto.randomUUID());
        return;
      }
      if (!result) setError(t.common.error);
      else if (result.error === "blocked") setError(t.conversation.sendBlocked[result.reason]);
      else if (result.error === "too_long") setError(t.conversation.tooLong);
      else if (result.error === "failed") setError(t.conversation.sendFailed);
      else setError(t.common.error);
    });

  const run = (fn: () => Promise<{ ok: boolean }>) =>
    startTransition(async () => {
      setError(null);
      const result = await fn().catch(() => ({ ok: false }));
      if (!result.ok) setError(t.common.error);
    });

  const stateLabel =
    p.state === "human_control"
      ? t.conversation.stateHuman
      : p.state === "opted_out"
        ? t.conversation.stateOptedOut
        : p.state === "closed"
          ? t.conversation.stateClosed
          : t.conversation.stateAi;

  return (
    <div className="mthread card">
      <div className="mth">
        <Link className="btn sm g mback" href="/messages" aria-label={t.pl.msgs.back}>
          <Icon name="x" size={14} />
        </Link>
        <div className="grow">
          <b>{p.name}</b>
          <div className="sm">
            <a className="tel" href={`tel:${p.phone}`}>
              <Icon name="phone" size={13} />
              {p.phoneLabel}
            </a>{" "}
            · {p.service}
          </div>
        </div>
        <span className={p.state === "human_control" ? "pill warn" : "pill info"}>
          {stateLabel}
        </span>
        {p.state === "ai_active" && (
          <button
            type="button"
            className="btn sm"
            disabled={pending}
            onClick={() => run(() => takeOver(p.leadId))}
          >
            {t.conversation.takeOver}
          </button>
        )}
        {p.state === "human_control" && (
          <button
            type="button"
            className="btn sm"
            disabled={pending}
            onClick={() => run(() => giveBackToAi(p.leadId))}
          >
            {t.conversation.giveBack}
          </button>
        )}
        <Link className="btn sm" href={`/leads?lead=${p.leadId}`}>
          {t.pl.msgs.openRecord}
        </Link>
      </div>

      {p.handoffs.length > 0 && (
        <div
          className={p.handoffs.some((h) => h.emergency) ? "note bad" : "note"}
          style={{ margin: "10px 16px 0", display: "flex", gap: 10, alignItems: "flex-start" }}
        >
          <div style={{ flex: 1 }}>
            <b>{t.conversation.handoff}</b>
            {p.handoffs.map((h) => (
              <div key={h.id}>
                {h.reason} · {h.at}
                {h.summary ? ` — ${h.summary}` : ""}
              </div>
            ))}
          </div>
          <button
            type="button"
            className="btn sm"
            disabled={pending}
            onClick={() => run(() => resolveHandoffs(p.leadId))}
          >
            <Icon name="check" size={14} />
            {t.conversation.resolve}
          </button>
        </div>
      )}

      <div className="mbody" ref={thread}>
        {p.messages.length === 0 && (
          <div className="empty">
            <h4>{t.conversation.empty}</h4>
          </div>
        )}
        {p.messages.map((m) => {
          const inbound = m.direction === "inbound";
          const failed =
            m.status === "blocked" || m.status === "failed" || m.status === "undelivered";
          return (
            <div
              key={m.id}
              className={inbound ? "bub in" : failed ? "bub out miss" : "bub out"}
              style={
                !inbound && !failed && m.senderType === "human"
                  ? { background: "var(--brand-d)" }
                  : failed
                    ? { background: "#fff", alignSelf: "flex-end" }
                    : undefined
              }
            >
              <div>{m.body}</div>
              <small style={failed ? { color: "var(--bad)" } : undefined}>
                {t.conversation.sentBy[m.senderType as keyof typeof t.conversation.sentBy] ??
                  m.senderType}{" "}
                · {m.at}
                {failed &&
                  ` · ${t.conversation.blocked}${
                    m.blockedReason
                      ? ` (${t.conversation.sendBlocked[m.blockedReason as keyof typeof t.conversation.sendBlocked] ?? m.blockedReason})`
                      : ""
                  }`}
              </small>
            </div>
          );
        })}
      </div>

      <div className="mcomp">
        <div className={p.optedOut ? "note bad" : "note"}>
          {p.optedOut ? t.lead.optedOut : t.pl.msgs.gateNote}
        </div>
        {!p.optedOut && p.quick.length > 0 && (
          <div className="mtools">
            <select
              className="in"
              value=""
              aria-label={t.pl.msgs.quick}
              onChange={(e) => {
                const q = p.quick.find((x) => x.key === e.target.value);
                if (q) setDraft(q.text);
              }}
            >
              <option value="">{t.pl.msgs.quick}</option>
              {p.quick.map((q) => (
                <option key={q.key} value={q.key}>
                  {q.label}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="mrow2">
          <textarea
            className="in"
            rows={2}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && draft.trim()) send();
            }}
            disabled={p.optedOut || pending}
            maxLength={MAX_HUMAN_SMS_CHARS}
            placeholder={p.optedOut ? t.lead.optedOut : t.pl.msgs.placeholder}
          />
          <div className="mbtns">
            <button
              type="button"
              className="btn p"
              disabled={p.optedOut || pending || !draft.trim()}
              onClick={send}
            >
              <Icon name="sms" size={15} />
              {pending ? t.conversation.sending : t.pl.msgs.send}
            </button>
          </div>
        </div>
        <div className="sm" style={{ display: "flex", justifyContent: "space-between" }}>
          <span style={{ color: "var(--bad)" }}>{error}</span>
          <span>
            {draft.length}/{MAX_HUMAN_SMS_CHARS}
          </span>
        </div>
      </div>
    </div>
  );
}
