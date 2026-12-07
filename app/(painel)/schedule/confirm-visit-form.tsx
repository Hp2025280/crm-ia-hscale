"use client";

import { useState, useTransition } from "react";
import { confirmAppointment, setVisitStatus } from "@/app/(painel)/_actions/appointments";
import { useI18n } from "@/components/panel/i18n-provider";
import { inputClass } from "@/components/panel/styles";
import { Button } from "@/components/ui/button";

type Props = {
  appointmentId: string;
  defaultDate: string;
  defaultStart: string;
  defaultEnd: string;
};

export function ConfirmVisitForm({ appointmentId, defaultDate, defaultStart, defaultEnd }: Props) {
  const { t } = useI18n();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ tone: "good" | "bad"; text: string } | null>(null);

  const submit = (form: FormData) =>
    startTransition(async () => {
      setMessage(null);
      const result = await confirmAppointment({
        id: appointmentId,
        date: String(form.get("date") ?? ""),
        start: String(form.get("start") ?? ""),
        end: String(form.get("end") ?? ""),
        technician: String(form.get("technician") ?? ""),
      }).catch(() => null);
      if (!result) return setMessage({ tone: "bad", text: t.common.error });
      if (!result.ok) {
        const text =
          result.error === "invalid_time"
            ? t.schedule.invalidTime
            : result.error === "in_past"
              ? t.schedule.inPast
              : t.common.error;
        return setMessage({ tone: "bad", text });
      }
      if (result.sms === "sent") return setMessage({ tone: "good", text: t.schedule.confirmed });
      const why =
        result.sms === "blocked"
          ? t.conversation.sendBlocked[result.reason]
          : result.sms === "template"
            ? `${t.lead.address}?`
            : t.conversation.sendFailed;
      setMessage({ tone: "bad", text: `${t.schedule.confirmedNoSms} ${why}` });
    });

  return (
    <form action={submit} className="mt-3 rounded-lg bg-surface-2 p-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1.4fr_1fr_1fr_1.4fr]">
        <label className="text-xs font-medium text-muted-foreground">
          {t.schedule.date}
          <input
            type="date"
            name="date"
            required
            defaultValue={defaultDate}
            className={inputClass}
          />
        </label>
        <label className="text-xs font-medium text-muted-foreground">
          {t.schedule.start}
          <input
            type="time"
            name="start"
            required
            step={900}
            defaultValue={defaultStart}
            className={inputClass}
          />
        </label>
        <label className="text-xs font-medium text-muted-foreground">
          {t.schedule.end}
          <input
            type="time"
            name="end"
            required
            step={900}
            defaultValue={defaultEnd}
            className={inputClass}
          />
        </label>
        <label className="text-xs font-medium text-muted-foreground">
          {t.schedule.technician}
          <input name="technician" maxLength={80} className={inputClass} />
        </label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {t.schedule.confirm}
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const r = await setVisitStatus(appointmentId, "cancelled").catch(() => null);
              if (!r?.ok) setMessage({ tone: "bad", text: t.common.error });
            })
          }
        >
          {t.schedule.cancel}
        </Button>
        <span className="text-xs text-muted-foreground">{t.schedule.confirmHint}</span>
      </div>
      {message && (
        <p className={message.tone === "good" ? "mt-2 text-sm text-good" : "mt-2 text-sm text-bad"}>
          {message.text}
        </p>
      )}
    </form>
  );
}
