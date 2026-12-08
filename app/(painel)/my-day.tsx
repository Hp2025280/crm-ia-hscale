"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { acknowledgeAlert } from "@/app/(painel)/_actions/alerts";
import { finishCall, startCall } from "@/app/(painel)/_actions/calls";
import { createTask, deleteTask, setTaskDone } from "@/app/(painel)/_actions/tasks";
import { useI18n } from "@/components/panel/i18n-provider";
import { Icon } from "@/components/plenum/icon";
import { Modal } from "@/components/plenum/modal";
import { Av } from "@/components/plenum/ui";

const OUTCOMES = [
  "answered",
  "no_answer",
  "voicemail",
  "busy",
  "wrong_number",
  "callback_requested",
] as const;

function useAction() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState(false);
  const run = (fn: () => Promise<{ ok: boolean }>) =>
    startTransition(async () => {
      setError(false);
      const result = await fn().catch(() => ({ ok: false }));
      if (!result.ok) setError(true);
    });
  return { pending, error, run };
}

export type CallRowProps = {
  taskId: string;
  status: string;
  leadId: string;
  name: string;
  phone: string;
  detail: string;
  kindLabel: string;
  dueLabel: string;
  overdue: boolean;
};

/** A call from the cadence: "Call" dials and starts the attempt, then the outcome is logged. */
export function CallRow(p: CallRowProps) {
  const { t } = useI18n();
  const { pending, error, run } = useAction();
  const inProgress = p.status === "in_progress";
  return (
    <div className="li" style={{ flexWrap: "wrap" }}>
      <div className="grow">
        <b>
          <Link href={`/leads?lead=${p.leadId}`}>{p.name}</Link>
        </b>
        <div className="sm tt">
          {p.kindLabel} · {p.detail}
        </div>
      </div>
      <span className={p.overdue ? "pill bad" : "pill info"}>
        <Icon name="clock" size={11} />
        {p.dueLabel}
      </span>
      {!inProgress && (
        <a
          className="btn sm p"
          href={`tel:${p.phone}`}
          aria-disabled={pending}
          onClick={() => run(() => startCall(p.taskId))}
        >
          <Icon name="phone" size={14} />
          {t.today.call}
        </a>
      )}
      {inProgress && (
        <div style={{ flexBasis: "100%" }}>
          <div className="sm" style={{ margin: "4px 0 6px" }}>
            {t.today.outcomePrompt}
          </div>
          <div className="chips">
            {OUTCOMES.map((o) => (
              <button
                key={o}
                type="button"
                className="btn sm"
                disabled={pending}
                onClick={() => run(() => finishCall(p.taskId, o))}
              >
                {t.outcome[o]}
              </button>
            ))}
          </div>
        </div>
      )}
      {error && (
        <div className="sm" style={{ color: "var(--bad)", flexBasis: "100%" }}>
          {t.common.error}
        </div>
      )}
    </div>
  );
}

export function AlertRow(p: {
  alertId: string;
  title: string;
  body: string;
  emergency: boolean;
  leadId: string | null;
  ago: string;
}) {
  const { t } = useI18n();
  const { pending, run } = useAction();
  return (
    <div className="li">
      <div
        className={p.emergency ? "ni alert" : "ni info"}
        style={{
          width: 30,
          height: 30,
          borderRadius: 9,
          display: "grid",
          placeItems: "center",
          flex: "none",
        }}
      >
        <Icon name="alert" size={16} />
      </div>
      <div className="grow">
        <b style={p.emergency ? { color: "var(--bad)" } : undefined}>
          {p.leadId ? <Link href={`/leads?lead=${p.leadId}`}>{p.title}</Link> : p.title}
        </b>
        {p.body && <div className="sm tt">{p.body}</div>}
        <div className="sm">{p.ago}</div>
      </div>
      <button
        type="button"
        className="btn sm"
        disabled={pending}
        onClick={() => run(() => acknowledgeAlert(p.alertId))}
      >
        <Icon name="check" size={14} />
        {t.today.acknowledge}
      </button>
    </div>
  );
}

export function TaskRow(p: {
  taskId: string;
  title: string;
  leadId: string | null;
  leadName: string | null;
  dueLabel: string;
  overdue: boolean;
  assignee: { id: string; name: string } | null;
}) {
  const { t } = useI18n();
  const { pending, error, run } = useAction();
  const [done, setDone] = useState(false);
  return (
    <div className={done ? "li done" : "li"}>
      <button
        type="button"
        className={done ? "chk on" : "chk"}
        aria-label={done ? t.pl.task.reopen : t.pl.task.done}
        aria-pressed={done}
        disabled={pending}
        onClick={() => {
          setDone(!done);
          run(() => setTaskDone(p.taskId, !done));
        }}
      >
        {done && <Icon name="check" />}
      </button>
      <div className="grow">
        <b className="tt">{p.title}</b>
        <div className="sm tt">
          {p.leadId && p.leadName && (
            <>
              <Link href={`/leads?lead=${p.leadId}`}>{p.leadName}</Link> ·{" "}
            </>
          )}
          <span style={p.overdue ? { color: "var(--bad)", fontWeight: 600 } : undefined}>
            {p.dueLabel}
          </span>
        </div>
        {error && (
          <div className="sm" style={{ color: "var(--bad)" }}>
            {t.common.error}
          </div>
        )}
      </div>
      {p.assignee && <Av name={p.assignee.name} id={p.assignee.id} />}
      <button
        type="button"
        className="btn sm g d"
        aria-label={t.pl.task.remove}
        disabled={pending}
        onClick={() => run(() => deleteTask(p.taskId))}
      >
        <Icon name="trash" size={14} />
      </button>
    </div>
  );
}

export function AddTaskButton({
  today,
  members,
  leads,
  meId,
}: {
  today: string;
  members: { id: string; name: string }[];
  leads: { id: string; name: string }[];
  meId: string;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <>
      <button type="button" className="btn p" onClick={() => setOpen(true)}>
        <Icon name="plus" size={16} />
        {t.pl.myday.addTask}
      </button>
      {open && (
        <Modal
          title={t.pl.task.title}
          onClose={() => setOpen(false)}
          footer={
            <>
              <button type="button" className="btn" onClick={() => setOpen(false)}>
                {t.pl.task.cancel}
              </button>
              <button type="submit" form="task-form" className="btn p" disabled={pending}>
                {t.pl.task.save}
              </button>
            </>
          }
        >
          <form
            id="task-form"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              startTransition(async () => {
                setError(false);
                const result = await createTask({
                  title: String(f.get("title") ?? ""),
                  leadId: String(f.get("leadId") ?? ""),
                  dueDate: String(f.get("dueDate") ?? ""),
                  dueTime: String(f.get("dueTime") ?? ""),
                  assignee: String(f.get("assignee") ?? ""),
                }).catch(() => ({ ok: false }));
                if (result.ok) setOpen(false);
                else setError(true);
              });
            }}
          >
            <label className="f">
              <span>{t.pl.task.what}</span>
              <input className="in" name="title" required maxLength={300} autoFocus />
            </label>
            <label className="f">
              <span>{t.pl.task.lead}</span>
              <select className="in" name="leadId" defaultValue="">
                <option value="">{t.pl.task.noLead}</option>
                {leads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </label>
            <div
              className="two"
              style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}
            >
              <label className="f">
                <span>{t.pl.task.due}</span>
                <input className="in" type="date" name="dueDate" defaultValue={today} required />
              </label>
              <label className="f">
                <span>&nbsp;</span>
                <input className="in" type="time" name="dueTime" defaultValue="17:00" required />
              </label>
            </div>
            <label className="f">
              <span>{t.pl.task.assignee}</span>
              <select className="in" name="assignee" defaultValue={meId}>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id === meId ? `${m.name} (${t.pl.task.me})` : m.name}
                  </option>
                ))}
              </select>
            </label>
            {error && (
              <div className="sm" style={{ color: "var(--bad)" }}>
                {t.common.error}
              </div>
            )}
          </form>
        </Modal>
      )}
    </>
  );
}
