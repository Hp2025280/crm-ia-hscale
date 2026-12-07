"use client";

import { useTransition } from "react";
import { setVisitStatus } from "@/app/(painel)/_actions/appointments";
import { useI18n } from "@/components/panel/i18n-provider";
import { Button } from "@/components/ui/button";

export function VisitActions({ appointmentId }: { appointmentId: string }) {
  const { t } = useI18n();
  const [pending, startTransition] = useTransition();
  const set = (status: "completed" | "no_show" | "cancelled") =>
    startTransition(async () => void (await setVisitStatus(appointmentId, status)));
  return (
    <div className="flex gap-1">
      <Button size="xs" variant="outline" disabled={pending} onClick={() => set("completed")}>
        {t.schedule.completed}
      </Button>
      <Button size="xs" variant="outline" disabled={pending} onClick={() => set("no_show")}>
        {t.schedule.noShow}
      </Button>
      <Button size="xs" variant="ghost" disabled={pending} onClick={() => set("cancelled")}>
        {t.common.cancel}
      </Button>
    </div>
  );
}
