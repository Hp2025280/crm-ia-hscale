"use client";

import { AlertTriangle, Check } from "lucide-react";
import Link from "next/link";
import { useTransition } from "react";
import { acknowledgeAlert } from "@/app/(painel)/_actions/alerts";
import { useI18n } from "@/components/panel/i18n-provider";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Props = {
  alertId: string;
  title: string;
  body: string;
  emergency: boolean;
  leadId: string | null;
  ago: string;
};

export function AlertRow({ alertId, title, body, emergency, leadId, ago }: Props) {
  const { t } = useI18n();
  const [pending, startTransition] = useTransition();
  const content = (
    <>
      <p className={cn("text-sm font-medium", emergency && "text-bad")}>
        {emergency && <AlertTriangle className="mr-1 inline size-4 align-text-bottom" />}
        {title}
      </p>
      {body && <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{body}</p>}
    </>
  );
  return (
    <li
      className={cn("flex items-start gap-3 py-3", emergency && "-mx-2 rounded-lg bg-bad/5 px-2")}
    >
      <div className="min-w-0 flex-1">
        {leadId ? (
          <Link href={`/leads/${leadId}`} className="block hover:text-brand">
            {content}
          </Link>
        ) : (
          content
        )}
        <p className="mt-1 text-[11px] text-muted-foreground">{ago}</p>
      </div>
      <Button
        size="sm"
        variant="ghost"
        disabled={pending}
        onClick={() => startTransition(async () => void (await acknowledgeAlert(alertId)))}
      >
        <Check />
        {t.today.acknowledge}
      </Button>
    </li>
  );
}
