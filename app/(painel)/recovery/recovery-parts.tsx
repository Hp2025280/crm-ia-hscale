"use client";

import { useState, useTransition } from "react";
import {
  logFollowUpAttempt,
  reactivateLead,
  saveRecoveryCadence,
} from "@/app/(painel)/_actions/recovery";
import { useI18n } from "@/components/panel/i18n-provider";
import { Icon } from "@/components/plenum/icon";
import { Modal } from "@/components/plenum/modal";
import {
  ATTEMPT_OUTCOMES,
  type AttemptOutcome,
  type Channel,
  CHANNELS,
  type RecoveryStep,
} from "@/lib/recovery/rules";

export function AttemptButton({ leadId, name }: { leadId: string; name: string }) {
  const { t } = useI18n();
  const rec = t.pl3.rec;
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(false);
  const [pending, start] = useTransition();
  return (
    <>
      <button type="button" className="btn sm p" onClick={() => setOpen(true)}>
        {rec.logAttempt}
      </button>
      {open && (
        <Modal
          title={rec.logAttempt}
          onClose={() => setOpen(false)}
          footer={
            <>
              {error && (
                <span className="sm" style={{ color: "var(--bad)" }}>
                  {rec.error}
                </span>
              )}
              <button type="button" className="btn" onClick={() => setOpen(false)}>
                {t.common.cancel}
              </button>
              <button type="submit" form="attempt-form" className="btn p" disabled={pending}>
                {t.common.save}
              </button>
            </>
          }
        >
          <div className="sm" style={{ marginTop: -6, marginBottom: 12 }}>
            {name}
          </div>
          <form
            id="attempt-form"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              start(async () => {
                const r = await logFollowUpAttempt({
                  leadId,
                  channel: String(f.get("channel")) as Channel,
                  outcome: String(f.get("outcome")) as AttemptOutcome,
                  note: String(f.get("note") ?? ""),
                }).catch(() => ({ ok: false as const, error: "error" }));
                setError(!r.ok);
                if (r.ok) setOpen(false);
              });
            }}
          >
            <div className="fg">
              <label className="f">
                <span>{rec.channel}</span>
                <select className="in" name="channel" defaultValue="call">
                  {CHANNELS.map((c) => (
                    <option key={c} value={c}>
                      {rec.ch[c]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="f">
                <span>{rec.result}</span>
                <select className="in" name="outcome" defaultValue="talked">
                  {ATTEMPT_OUTCOMES.map((o) => (
                    <option key={o} value={o}>
                      {rec.out[o]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="f">
              <span>{rec.note}</span>
              <textarea className="in" name="note" maxLength={1000} />
            </label>
          </form>
        </Modal>
      )}
    </>
  );
}

export function ReactivateButton({ leadId }: { leadId: string }) {
  const { t } = useI18n();
  const [pending, start] = useTransition();
  const [error, setError] = useState(false);
  return (
    <>
      {error && (
        <span className="sm" style={{ color: "var(--bad)" }}>
          {t.pl3.rec.error}
        </span>
      )}
      <button
        type="button"
        className="btn sm p"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await reactivateLead(leadId).catch(() => ({ ok: false as const }));
            setError(!r.ok);
          })
        }
      >
        <Icon name="refresh" size={14} />
        {t.pl3.rec.reactivate}
      </button>
    </>
  );
}

/** Recovery cadence (owners and managers edit; others read). */
export function CadenceEditor({
  steps,
  counts,
  canEdit,
}: {
  steps: RecoveryStep[];
  counts: number[];
  canEdit: boolean;
}) {
  const { t } = useI18n();
  const rec = t.pl3.rec;
  const [list, setList] = useState(steps);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const persist = (next: RecoveryStep[]) => {
    const sorted = [...next].sort((a, b) => a.day - b.day);
    setList(sorted);
    start(async () => {
      const r = await saveRecoveryCadence(sorted).catch(() => ({ ok: false as const }));
      setMsg(r.ok ? { ok: true, text: rec.saved } : { ok: false, text: rec.error });
    });
  };
  return (
    <div className="card">
      <div className="card-h">
        <h3>{rec.cadTitle}</h3>
        <span className="hint">{rec.cadSub}</span>
      </div>
      {list.map((s, i) => (
        <div className="li" key={`${i}-${s.day}-${s.ch}`}>
          <span className="av">{i + 1}</span>
          <div className="grow">
            <b>
              {s.day ? rec.dayN.replace("{n}", String(s.day)) : rec.day0} · {rec.ch[s.ch]}
            </b>
            <div className="sm">
              {counts[i] ?? 0} {rec.oppsAt}
            </div>
          </div>
          {canEdit && (
            <>
              <input
                className="in"
                type="number"
                min={0}
                max={365}
                style={{ width: 80 }}
                defaultValue={s.day}
                aria-label="day"
                disabled={pending}
                onBlur={(e) => {
                  const day = Math.min(365, Math.max(0, Math.round(Number(e.target.value)) || 0));
                  if (day !== s.day) persist(list.map((x, j) => (j === i ? { ...x, day } : x)));
                }}
              />
              <select
                className="in"
                style={{ width: "auto" }}
                value={s.ch}
                disabled={pending}
                aria-label={rec.channel}
                onChange={(e) =>
                  persist(
                    list.map((x, j) => (j === i ? { ...x, ch: e.target.value as Channel } : x)),
                  )
                }
              >
                {CHANNELS.map((c) => (
                  <option key={c} value={c}>
                    {rec.ch[c]}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn sm g d"
                aria-label="delete"
                disabled={pending || list.length < 2}
                onClick={() => persist(list.filter((_, j) => j !== i))}
              >
                <Icon name="trash" size={14} />
              </button>
            </>
          )}
        </div>
      ))}
      {canEdit && (
        <div style={{ marginTop: 12, display: "flex", gap: 10, alignItems: "center" }}>
          <button
            type="button"
            className="btn sm"
            disabled={pending || list.length >= 12}
            onClick={() =>
              persist([
                ...list,
                { day: Math.min(365, (list[list.length - 1]?.day ?? 0) + 7), ch: "call" },
              ])
            }
          >
            <Icon name="plus" size={14} />
            {rec.addStep}
          </button>
          {msg && (
            <span
              className="sm"
              role="status"
              style={{ color: msg.ok ? "var(--good)" : "var(--bad)" }}
            >
              {msg.text}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
