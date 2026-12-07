"use client";

import { AlertTriangle, Bot, Send, UserRound } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  giveBackToAi,
  resolveHandoffs,
  sendHumanMessage,
  takeOver,
} from "@/app/(painel)/_actions/conversation";
import { useI18n } from "@/components/panel/i18n-provider";
import { cardClass, sectionTitleClass } from "@/components/panel/styles";
import { Badge } from "@/components/panel/ui";
import { Button } from "@/components/ui/button";
import { MAX_HUMAN_SMS_CHARS } from "@/lib/panel/limits";
import { cn } from "@/lib/utils";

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
  state: string;
  optedOut: boolean;
  handoffs: { id: string; reason: string; emergency: boolean; summary: string; at: string }[];
  messages: Message[];
};

export function ConversationPanel({ leadId, state, optedOut, handoffs, messages }: Props) {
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
  }, [messages.length]);

  const send = () =>
    startTransition(async () => {
      setError(null);
      const result = await sendHumanMessage(leadId, draft, clientKey).catch(() => null);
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
    state === "human_control"
      ? t.conversation.stateHuman
      : state === "opted_out"
        ? t.conversation.stateOptedOut
        : state === "closed"
          ? t.conversation.stateClosed
          : t.conversation.stateAi;

  return (
    <section className={cn(cardClass, "flex flex-col")}>
      <div className="flex flex-wrap items-center gap-3 border-b border-border px-5 py-4">
        <h2 className={sectionTitleClass}>{t.conversation.title}</h2>
        <Badge
          tone={state === "human_control" ? "warm" : state === "ai_active" ? "brand" : "neutral"}
        >
          {state === "human_control" ? (
            <UserRound className="mr-1 size-3" />
          ) : state === "ai_active" ? (
            <Bot className="mr-1 size-3" />
          ) : null}
          {stateLabel}
        </Badge>
        <div className="ml-auto">
          {state === "ai_active" && (
            <Button
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={() => run(() => takeOver(leadId))}
            >
              {t.conversation.takeOver}
            </Button>
          )}
          {state === "human_control" && (
            <Button
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={() => run(() => giveBackToAi(leadId))}
            >
              {t.conversation.giveBack}
            </Button>
          )}
        </div>
      </div>

      {handoffs.length > 0 && (
        <div
          className={cn(
            "border-b border-border px-5 py-3 text-sm",
            handoffs.some((h) => h.emergency) ? "bg-bad/5" : "bg-warm/5",
          )}
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className={cn(
                "mt-0.5 size-4 shrink-0",
                handoffs.some((h) => h.emergency) ? "text-bad" : "text-warm",
              )}
            />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="font-medium">{t.conversation.handoff}</p>
              {handoffs.map((h) => (
                <p key={h.id} className="text-muted-foreground">
                  <span className="font-medium text-foreground">{h.reason}</span> · {h.at}
                  {h.summary ? ` — ${h.summary}` : ""}
                </p>
              ))}
            </div>
            <Button
              size="sm"
              variant="ghost"
              disabled={pending}
              onClick={() => run(() => resolveHandoffs(leadId))}
            >
              {t.conversation.resolve}
            </Button>
          </div>
        </div>
      )}

      <div
        ref={thread}
        className="max-h-[60vh] min-h-64 space-y-3 overflow-y-auto bg-surface-2/60 px-5 py-4"
      >
        {messages.length === 0 && (
          <p className="py-10 text-center text-sm text-muted-foreground">{t.conversation.empty}</p>
        )}
        {messages.map((m) => {
          const inbound = m.direction === "inbound";
          const failed =
            m.status === "blocked" || m.status === "failed" || m.status === "undelivered";
          return (
            <div key={m.id} className={cn("flex", inbound ? "justify-start" : "justify-end")}>
              <div className="max-w-[80%]">
                <div
                  className={cn(
                    "rounded-2xl px-3.5 py-2 text-sm whitespace-pre-wrap",
                    inbound
                      ? "rounded-bl-sm border border-border bg-card"
                      : m.senderType === "human"
                        ? "rounded-br-sm bg-brand-dark text-white"
                        : "rounded-br-sm bg-brand text-white",
                    failed && "opacity-60",
                  )}
                >
                  {m.body}
                </div>
                <p
                  className={cn("mt-1 text-[11px] text-muted-foreground", !inbound && "text-right")}
                >
                  {t.conversation.sentBy[m.senderType as keyof typeof t.conversation.sentBy] ??
                    m.senderType}{" "}
                  · {m.at}
                  {failed && (
                    <span className="ml-1 font-medium text-bad">
                      · {t.conversation.blocked}
                      {m.blockedReason
                        ? ` (${t.conversation.sendBlocked[m.blockedReason as keyof typeof t.conversation.sendBlocked] ?? m.blockedReason})`
                        : ""}
                    </span>
                  )}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      <div className="border-t border-border p-4">
        <div className="flex items-end gap-2">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && draft.trim()) send();
            }}
            disabled={optedOut || pending}
            rows={2}
            maxLength={MAX_HUMAN_SMS_CHARS}
            placeholder={optedOut ? t.lead.optedOut : t.conversation.placeholder}
            className="min-h-10 flex-1 resize-y rounded-lg border border-input bg-card px-3 py-2 text-sm outline-none focus:border-ring focus:ring-3 focus:ring-ring/20 disabled:opacity-60"
          />
          <Button size="lg" disabled={optedOut || pending || !draft.trim()} onClick={send}>
            <Send />
            {pending ? t.conversation.sending : t.conversation.send}
          </Button>
        </div>
        <div className="mt-1 flex justify-between text-[11px] text-muted-foreground">
          <span className="text-bad">{error}</span>
          <span>
            {draft.length}/{MAX_HUMAN_SMS_CHARS}
          </span>
        </div>
      </div>
    </section>
  );
}
