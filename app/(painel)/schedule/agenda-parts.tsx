"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { confirmAppointment, setVisitStatus } from "@/app/(painel)/_actions/appointments";
import { useI18n } from "@/components/panel/i18n-provider";
import { Icon } from "@/components/plenum/icon";
import { Modal } from "@/components/plenum/modal";

function useParamNav() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  return (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v === null || v === "") next.delete(k);
      else next.set(k, v);
    }
    const qs = next.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };
}

export function WeekNav({ week }: { week: number }) {
  const { t } = useI18n();
  const nav = useParamNav();
  return (
    <div className="seg">
      <button
        type="button"
        aria-label={t.pl.agenda.prev}
        onClick={() => nav({ w: String(week - 1) })}
      >
        <Icon name="l" size={16} />
      </button>
      <button type="button" onClick={() => nav({ w: null })}>
        {t.pl.agenda.today}
      </button>
      <button
        type="button"
        aria-label={t.pl.agenda.next}
        onClick={() => nav({ w: String(week + 1) })}
      >
        <Icon name="r" size={16} />
      </button>
    </div>
  );
}

export function WhoSelect({
  who,
  members,
}: {
  who: string;
  members: { id: string; name: string }[];
}) {
  const { t } = useI18n();
  const nav = useParamNav();
  return (
    <select
      className="in"
      aria-label={t.pl.agenda.technician}
      value={who}
      onChange={(e) => nav({ who: e.target.value })}
    >
      <option value="">{t.pl.agenda.everyone}</option>
      {members.map((m) => (
        <option key={m.id} value={m.id}>
          {m.name}
        </option>
      ))}
    </select>
  );
}

export function EventButton({
  id,
  status,
  title,
  detail,
}: {
  id: string;
  status: string;
  title: string;
  detail: string;
}) {
  const nav = useParamNav();
  const cls = status === "no_show" ? "noshow" : status;
  return (
    <button type="button" className={`ev s-${cls}`} onClick={() => nav({ visit: id })}>
      <b>{title}</b>
      {detail}
    </button>
  );
}

/** "Confirm" on a visit request: date, time window and technician, then the lead gets the SMS. */
export function ConfirmButton({
  appointmentId,
  name,
  defaultDate,
  technicians,
}: {
  appointmentId: string;
  name: string;
  defaultDate: string;
  technicians: { id: string; name: string }[];
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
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
        technicianId: String(form.get("technicianId") ?? ""),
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
      if (result.sms === "sent") {
        setOpen(false);
        return;
      }
      const why =
        result.sms === "blocked"
          ? t.conversation.sendBlocked[result.reason]
          : result.sms === "template"
            ? `${t.lead.address}?`
            : t.conversation.sendFailed;
      setMessage({ tone: "bad", text: `${t.schedule.confirmedNoSms} ${why}` });
    });

  return (
    <>
      <button type="button" className="btn sm p" onClick={() => setOpen(true)}>
        <Icon name="check" size={14} />
        {t.pl.myday.confirm}
      </button>
      {open && (
        <Modal
          title={`${t.pl.agenda.confirmTitle} · ${name}`}
          onClose={() => setOpen(false)}
          footer={
            <>
              <button
                type="button"
                className="btn d"
                style={{ marginRight: "auto" }}
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    const r = await setVisitStatus(appointmentId, "cancelled").catch(() => null);
                    if (r?.ok) setOpen(false);
                    else setMessage({ tone: "bad", text: t.common.error });
                  })
                }
              >
                {t.schedule.cancel}
              </button>
              <button type="button" className="btn" onClick={() => setOpen(false)}>
                {t.common.cancel}
              </button>
              <button type="submit" form="confirm-form" className="btn p" disabled={pending}>
                {t.schedule.confirm}
              </button>
            </>
          }
        >
          <form id="confirm-form" action={submit}>
            <label className="f">
              <span>{t.schedule.date}</span>
              <input className="in" type="date" name="date" required defaultValue={defaultDate} />
            </label>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <label className="f">
                <span>{t.schedule.start}</span>
                <input
                  className="in"
                  type="time"
                  name="start"
                  required
                  step={900}
                  defaultValue="09:00"
                />
              </label>
              <label className="f">
                <span>{t.schedule.end}</span>
                <input
                  className="in"
                  type="time"
                  name="end"
                  required
                  step={900}
                  defaultValue="11:00"
                />
              </label>
            </div>
            <label className="f">
              <span>{t.schedule.technician}</span>
              <select className="in" name="technicianId" defaultValue="">
                <option value="">—</option>
                {technicians.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="sm">{t.schedule.confirmHint}</div>
            {message && (
              <div
                className="sm"
                style={{
                  marginTop: 8,
                  color: message.tone === "good" ? "var(--good)" : "var(--bad)",
                }}
              >
                {message.text}
              </div>
            )}
          </form>
        </Modal>
      )}
    </>
  );
}

export function VisitStatusButtons({ appointmentId }: { appointmentId: string }) {
  const { t } = useI18n();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState(false);
  const set = (status: "completed" | "no_show" | "cancelled") =>
    startTransition(async () => {
      setError(false);
      const r = await setVisitStatus(appointmentId, status).catch(() => null);
      if (!r?.ok) setError(true);
    });
  return (
    <>
      <button
        type="button"
        className="btn sm p"
        disabled={pending}
        onClick={() => set("completed")}
      >
        <Icon name="check" size={14} />
        {t.pl.agenda.complete}
      </button>
      <button type="button" className="btn sm d" disabled={pending} onClick={() => set("no_show")}>
        {t.pl.agenda.noShow}
      </button>
      <button
        type="button"
        className="btn sm d"
        disabled={pending}
        onClick={() => set("cancelled")}
      >
        {t.pl.agenda.cancel}
      </button>
      {error && (
        <span className="sm" style={{ color: "var(--bad)" }}>
          {t.common.error}
        </span>
      )}
    </>
  );
}
