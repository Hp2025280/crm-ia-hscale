"use client";

import { useState, useTransition } from "react";
import {
  type SettingsResult,
  updateCompany,
  updateHours,
  updateService,
  updateTemplate,
  updateZips,
} from "@/app/(painel)/_actions/settings";
import { saveFinancingPlans } from "@/app/(painel)/_actions/recovery";
import { useI18n } from "@/components/panel/i18n-provider";
import { Icon } from "@/components/plenum/icon";
import { Modal } from "@/components/plenum/modal";
import type { ServiceType } from "@/lib/leads/services";
import type { FinancingPlan } from "@/lib/recovery/rules";
import {
  type EditableTemplate,
  US_TIMEZONES,
  WEEK_DAYS,
  type WeekDay,
} from "@/lib/tenant/editable";

type Msg = { ok: boolean; text: string } | null;

/** Runs a save action and turns its result into a short message. */
function useSave() {
  const { t } = useI18n();
  const s = t.pl2.set;
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<Msg>(null);
  const run = (action: () => Promise<SettingsResult>, onOk?: () => void) =>
    start(async () => {
      setMsg(null);
      const r = await action().catch((): SettingsResult => ({ ok: false, error: "failed" }));
      if (r.ok) {
        setMsg({ ok: true, text: s.saved });
        onOk?.();
        return;
      }
      const text =
        r.error === "hours"
          ? s.errors.hours
          : r.error === "zip"
            ? s.errors.zip.replace("{zip}", r.detail ?? "")
            : r.error === "placeholder"
              ? s.errors.placeholder.replace("{p}", `{${r.detail ?? ""}}`)
              : r.error === "stop"
                ? s.errors.stop
                : r.error === "invalid"
                  ? s.errors.invalid
                  : s.errors.failed;
      setMsg({ ok: false, text });
    });
  return { pending, msg, run };
}

function MsgLine({ msg }: { msg: Msg }) {
  if (!msg) return null;
  return (
    <span className="sm" role="status" style={{ color: msg.ok ? "var(--good)" : "var(--bad)" }}>
      {msg.text}
    </span>
  );
}

function SaveRow({ pending, msg }: { pending: boolean; msg: Msg }) {
  const { t } = useI18n();
  return (
    <div className="acts" style={{ alignItems: "center", gap: 10 }}>
      <button type="submit" className="btn p" disabled={pending}>
        {t.pl2.set.save}
      </button>
      <MsgLine msg={msg} />
    </div>
  );
}

export function CompanyForm({ name, timezone }: { name: string; timezone: string }) {
  const { t } = useI18n();
  const s = t.pl2.set;
  const { pending, msg, run } = useSave();
  return (
    <form
      action={(f) =>
        run(() =>
          updateCompany({
            name: String(f.get("name") ?? ""),
            timezone: String(f.get("timezone") ?? "") as (typeof US_TIMEZONES)[number],
          }),
        )
      }
    >
      <label className="f">
        <span>{s.name}</span>
        <input className="in" name="name" defaultValue={name} required maxLength={80} />
      </label>
      <label className="f">
        <span>{s.tz}</span>
        <select className="in" name="timezone" defaultValue={timezone}>
          {US_TIMEZONES.map((z) => (
            <option key={z} value={z}>
              {z.replace("_", " ")}
            </option>
          ))}
        </select>
        <div className="sm" style={{ marginTop: 5 }}>
          {s.tzHint}
        </div>
      </label>
      <SaveRow pending={pending} msg={msg} />
    </form>
  );
}

export function HoursForm(props: {
  days: WeekDay[];
  start: string;
  end: string;
  provisional: boolean;
}) {
  const { t } = useI18n();
  const s = t.pl2.set;
  const { pending, msg, run } = useSave();
  return (
    <form
      action={(f) =>
        run(() =>
          updateHours({
            days: WEEK_DAYS.filter((d) => f.get(`day-${d}`) === "on"),
            start: String(f.get("start") ?? ""),
            end: String(f.get("end") ?? ""),
          }),
        )
      }
    >
      {props.provisional && (
        <div className="sm" style={{ color: "var(--warm)", marginBottom: 10 }}>
          {s.provisional}
        </div>
      )}
      <div className="hrsrow">
        <div className="tgl days">
          {WEEK_DAYS.map((d) => (
            <label key={d}>
              <input type="checkbox" name={`day-${d}`} defaultChecked={props.days.includes(d)} />
              <span>{t.pl2.days[d]}</span>
            </label>
          ))}
        </div>
        <input
          className="in"
          type="time"
          name="start"
          defaultValue={props.start}
          style={{ width: "auto" }}
          aria-label="start"
        />
        <span>–</span>
        <input
          className="in"
          type="time"
          name="end"
          defaultValue={props.end}
          style={{ width: "auto" }}
          aria-label="end"
        />
      </div>
      <SaveRow pending={pending} msg={msg} />
    </form>
  );
}

export function EditServiceButton(props: {
  serviceKey: ServiceType;
  name: string;
  questions: string[];
}) {
  const { t } = useI18n();
  const s = t.pl2.set;
  const [open, setOpen] = useState(false);
  const { pending, msg, run } = useSave();
  return (
    <>
      <button type="button" className="btn sm" onClick={() => setOpen(true)} aria-label={s.edit}>
        <Icon name="edit" size={14} />
        {s.edit}
      </button>
      {open && (
        <Modal
          title={s.editService}
          onClose={() => setOpen(false)}
          wide
          footer={
            <>
              <MsgLine msg={msg} />
              <button type="button" className="btn" onClick={() => setOpen(false)}>
                {s.cancel}
              </button>
              <button type="submit" form="service-form" className="btn p" disabled={pending}>
                {s.save}
              </button>
            </>
          }
        >
          <form
            id="service-form"
            action={(f) =>
              run(
                () =>
                  updateService({
                    key: props.serviceKey,
                    name: String(f.get("name") ?? ""),
                    questions: String(f.get("questions") ?? "").split("\n"),
                  }),
                () => setOpen(false),
              )
            }
          >
            <label className="f">
              <span>{t.pl2.dash.col.name}</span>
              <input className="in" name="name" defaultValue={props.name} required maxLength={60} />
            </label>
            <label className="f">
              <span>{s.questions}</span>
              <textarea
                className="in"
                name="questions"
                rows={8}
                defaultValue={props.questions.join("\n")}
              />
              <div className="sm" style={{ marginTop: 5 }}>
                {s.questionsHint}
              </div>
            </label>
          </form>
        </Modal>
      )}
    </>
  );
}

export function ZipsForm({ zips }: { zips: string[] }) {
  const { t } = useI18n();
  const s = t.pl2.set;
  const { pending, msg, run } = useSave();
  return (
    <form action={(f) => run(() => updateZips(String(f.get("zips") ?? "")))}>
      <label className="f">
        <span>{s.zipsHint}</span>
        <textarea className="in" name="zips" rows={4} defaultValue={zips.join(" ")} />
      </label>
      <SaveRow pending={pending} msg={msg} />
    </form>
  );
}

export function TemplateForm(props: {
  templateKey: EditableTemplate;
  label: string;
  text: string;
  placeholders: readonly string[];
}) {
  const { t } = useI18n();
  const s = t.pl2.set;
  const { pending, msg, run } = useSave();
  return (
    <form
      action={(f) =>
        run(() => updateTemplate({ key: props.templateKey, text: String(f.get("text") ?? "") }))
      }
    >
      <label className="f" style={{ marginBottom: 8 }}>
        <span>{props.label}</span>
        <textarea className="in" name="text" rows={3} defaultValue={props.text} maxLength={480} />
      </label>
      <div className="acts" style={{ alignItems: "center", gap: 10, marginBottom: 18 }}>
        <span className="sm grow">
          {s.placeholders}: {props.placeholders.map((p) => `{${p}}`).join(" ")}
        </span>
        <MsgLine msg={msg} />
        <button type="submit" className="btn sm" disabled={pending}>
          {s.save}
        </button>
      </div>
    </form>
  );
}

/** Financing plans used by the simulator (lead drawer, Sales Recovery, quote). */
export function FinancingPlansForm({ plans }: { plans: FinancingPlan[] }) {
  const { t } = useI18n();
  const fin = t.pl3.fin;
  const s = t.pl2.set;
  const [rows, setRows] = useState(plans);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<Msg>(null);
  const set = (i: number, patch: Partial<FinancingPlan>) => {
    setMsg(null);
    setRows((prev) => prev.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await saveFinancingPlans(rows).catch(() => ({ ok: false as const }));
          setMsg(r.ok ? { ok: true, text: s.saved } : { ok: false, text: s.errors.invalid });
        });
      }}
    >
      {!rows.length && (
        <div className="sm" style={{ marginBottom: 8 }}>
          {fin.noPlans}
        </div>
      )}
      <div className="tw">
        <table className="jt">
          <thead>
            <tr>
              <th>{fin.name}</th>
              <th className="n">{fin.apr}</th>
              <th className="n">{fin.months}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.id}>
                <td data-l={fin.name}>
                  <input
                    className="in"
                    value={r.name}
                    required
                    maxLength={60}
                    onChange={(e) => set(i, { name: e.target.value })}
                  />
                </td>
                <td className="n" data-l={fin.apr}>
                  <input
                    className="in"
                    type="number"
                    min={0}
                    max={40}
                    step={0.01}
                    style={{ width: 90 }}
                    value={r.apr}
                    onChange={(e) => set(i, { apr: Number(e.target.value) || 0 })}
                  />
                </td>
                <td className="n" data-l={fin.months}>
                  <input
                    className="in"
                    type="number"
                    min={1}
                    max={240}
                    step={1}
                    style={{ width: 80 }}
                    value={r.months}
                    onChange={(e) => set(i, { months: Math.round(Number(e.target.value)) || 1 })}
                  />
                </td>
                <td style={{ textAlign: "right" }}>
                  <button
                    type="button"
                    className="btn sm ghost"
                    aria-label={fin.remove}
                    title={fin.remove}
                    onClick={() => {
                      setMsg(null);
                      setRows((prev) => prev.filter((_, j) => j !== i));
                    }}
                  >
                    <Icon name="trash" size={14} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="acts" style={{ alignItems: "center", gap: 10, marginTop: 12 }}>
        {rows.length < 6 && (
          <button
            type="button"
            className="btn"
            onClick={() =>
              setRows((prev) => [
                ...prev,
                {
                  id: `f${Date.now().toString(36)}`,
                  name: "",
                  apr: 0,
                  months: 12,
                },
              ])
            }
          >
            <Icon name="plus" size={14} />
            {fin.add}
          </button>
        )}
        <button type="submit" className="btn p" disabled={pending}>
          {s.save}
        </button>
        <MsgLine msg={msg} />
      </div>
    </form>
  );
}

/** One public link with copy + open (Plenum "Public links" card). */
export function PublicLinkRow({ title, sub, url }: { title: string; sub: string; url: string }) {
  const { t } = useI18n();
  const l = t.pl3.links;
  const [copied, setCopied] = useState(false);
  return (
    <div className="li">
      <div className="grow">
        <b>{title}</b>
        <div className="sm">{sub}</div>
        <input
          className="in"
          readOnly
          value={url}
          aria-label={title}
          style={{ marginTop: 6, fontSize: 12 }}
        />
      </div>
      <div style={{ display: "flex", gap: 6, flexDirection: "column" }}>
        <button
          type="button"
          className="btn sm"
          onClick={() =>
            navigator.clipboard.writeText(url).then(
              () => setCopied(true),
              () => setCopied(false),
            )
          }
        >
          <Icon name="copy" size={13} />
          {copied ? l.copied : l.copy}
        </button>
        <a className="btn sm" href={url} target="_blank" rel="noopener noreferrer">
          {l.preview}
        </a>
      </div>
    </div>
  );
}
