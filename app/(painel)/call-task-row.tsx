"use client";

import { Phone } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { finishCall, startCall } from "@/app/(painel)/_actions/calls";
import { useI18n } from "@/components/panel/i18n-provider";
import { Badge, URGENCY_TONE } from "@/components/panel/ui";
import { Button } from "@/components/ui/button";

const OUTCOMES = [
  "answered",
  "no_answer",
  "voicemail",
  "busy",
  "wrong_number",
  "callback_requested",
] as const;

type Props = {
  taskId: string;
  status: string;
  leadId: string;
  name: string;
  phone: string;
  phoneLabel: string;
  kindLabel: string;
  serviceLabel: string;
  urgency: string;
  urgencyLabel: string;
  dueLabel: string;
  overdue: boolean;
};

export function CallTaskRow(props: Props) {
  const { t } = useI18n();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState(false);
  const inProgress = props.status === "in_progress";

  const run = (fn: () => Promise<{ ok: boolean }>) =>
    startTransition(async () => {
      setError(false);
      const result = await fn().catch(() => ({ ok: false }));
      if (!result.ok) setError(true);
    });

  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Link href={`/leads/${props.leadId}`} className="font-medium hover:text-brand">
          {props.name}
        </Link>
        {props.name !== props.phoneLabel && (
          <span className="text-sm text-muted-foreground">{props.phoneLabel}</span>
        )}
        <Badge tone="brand">{props.kindLabel}</Badge>
        {props.urgency !== "unknown" && props.urgency !== "normal" && (
          <Badge tone={URGENCY_TONE[props.urgency]}>{props.urgencyLabel}</Badge>
        )}
        <span
          className={
            props.overdue ? "text-xs font-medium text-hot" : "text-xs text-muted-foreground"
          }
        >
          {props.overdue ? t.today.overdue : t.today.due} · {props.dueLabel}
        </span>
        <div className="ml-auto">
          {!inProgress && (
            <a
              href={`tel:${props.phone}`}
              onClick={() => run(() => startCall(props.taskId))}
              aria-disabled={pending}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-brand px-3 text-sm font-medium text-white hover:bg-brand-dark"
            >
              <Phone className="size-4" />
              {t.today.call}
            </a>
          )}
        </div>
      </div>
      <p className="mt-0.5 text-xs text-muted-foreground">{props.serviceLabel}</p>

      {inProgress && (
        <div className="mt-3 rounded-lg bg-surface-2 p-3">
          <p className="mb-2 text-xs font-medium text-muted-foreground">{t.today.outcomePrompt}</p>
          <div className="flex flex-wrap gap-2">
            {OUTCOMES.map((outcome) => (
              <Button
                key={outcome}
                size="sm"
                variant="outline"
                disabled={pending}
                onClick={() => run(() => finishCall(props.taskId, outcome))}
              >
                {t.outcome[outcome]}
              </Button>
            ))}
          </div>
        </div>
      )}
      {error && <p className="mt-2 text-xs text-bad">{t.common.error}</p>}
    </li>
  );
}
