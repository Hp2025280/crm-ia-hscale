"use client";

import { useRouter } from "next/navigation";
import { type ReactNode, useActionState, useState, useTransition } from "react";
import {
  addLeadNote,
  type LeadFormState,
  moveLeadStage,
  updateLead,
} from "@/app/(painel)/_actions/leads";
import { useI18n } from "@/components/panel/i18n-provider";
import { Icon } from "@/components/plenum/icon";
import { Drawer, Modal } from "@/components/plenum/modal";
import { LEAD_SERVICE_TYPES } from "@/lib/leads/services";
import { LEAD_STAGES } from "@/lib/leads/stages";
import { LOSS_REASONS } from "@/lib/recovery/rules";
import { WonModal } from "./pipeline";

/** Plenum's fixed reasons; an older free-text reason stays selectable as it was. */
function lossOptions(labels: Record<string, string>, current: string): [string, string][] {
  const fixed = LOSS_REASONS.map((r): [string, string] => [r, labels[r] ?? r]);
  return current && !(LOSS_REASONS as readonly string[]).includes(current)
    ? [[current, current], ...fixed]
    : [["", "—"], ...fixed];
}

export function DrawerFrame({
  closeHref,
  label,
  children,
}: {
  closeHref: string;
  label: string;
  children: ReactNode;
}) {
  const router = useRouter();
  return (
    <Drawer label={label} onClose={() => router.push(closeHref, { scroll: false })}>
      {children}
    </Drawer>
  );
}

export function CloseButton({ closeHref }: { closeHref: string }) {
  const router = useRouter();
  const { t } = useI18n();
  return (
    <button
      type="button"
      className="btn sm g"
      aria-label={t.pl.drawer.close}
      onClick={() => router.push(closeHref, { scroll: false })}
    >
      <Icon name="x" />
    </button>
  );
}

/** "Mark as won" (asks the deal value) and "Mark as lost" (asks why). */
export function OutcomeButtons({
  leadId,
  name,
  valueCents,
  stage,
  compact,
}: {
  leadId: string;
  name: string;
  valueCents: number | null;
  stage: string;
  /** Icon-only buttons (tables). */
  compact?: boolean;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState<"won" | "lost" | null>(null);
  const [error, setError] = useState(false);
  const [pending, startTransition] = useTransition();

  const move = (to: string, value = "", reason = "") =>
    startTransition(async () => {
      setError(false);
      const result = await moveLeadStage(leadId, to, value, reason).catch(() => null);
      if (result?.ok) setOpen(null);
      else setError(true);
    });

  return (
    <>
      {stage !== "won" && (
        <button
          type="button"
          className="btn sm"
          disabled={pending}
          onClick={() => setOpen("won")}
          aria-label={t.pl.drawer.markWon}
          title={t.pl.drawer.markWon}
        >
          <Icon name="check" size={14} />
          {!compact && t.pl.drawer.markWon}
        </button>
      )}
      {stage !== "lost" && (
        <button
          type="button"
          className="btn sm d"
          disabled={pending}
          onClick={() => setOpen("lost")}
          aria-label={t.pl.drawer.markLost}
          title={t.pl.drawer.markLost}
        >
          {compact ? <Icon name="x" size={14} /> : t.pl.drawer.markLost}
        </button>
      )}
      {error && (
        <span className="sm" style={{ color: "var(--bad)" }}>
          {t.common.error}
        </span>
      )}
      {open === "won" && (
        <WonModal
          name={name}
          initialCents={valueCents}
          onCancel={() => setOpen(null)}
          onConfirm={(value) => move("won", value)}
        />
      )}
      {open === "lost" && (
        <Modal
          title={t.pl.drawer.markLost}
          onClose={() => setOpen(null)}
          footer={
            <>
              <button type="button" className="btn" onClick={() => setOpen(null)}>
                {t.leads.cancel}
              </button>
              <button type="submit" form="lost-form" className="btn d" disabled={pending}>
                {t.pl.drawer.markLost}
              </button>
            </>
          }
        >
          <form
            id="lost-form"
            onSubmit={(e) => {
              e.preventDefault();
              move("lost", "", String(new FormData(e.currentTarget).get("reason") ?? ""));
            }}
          >
            <label className="f">
              <span>{t.pl.drawer.lostReason}</span>
              <select className="in" name="reason" defaultValue="" required autoFocus>
                <option value="" disabled>
                  —
                </option>
                {LOSS_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {t.pl3.rp.loss[r]}
                  </option>
                ))}
              </select>
              <div className="sm" style={{ marginTop: 6 }}>
                {t.pl.drawer.lostHint}
              </div>
            </label>
          </form>
        </Modal>
      )}
    </>
  );
}

export type LeadValues = {
  first_name: string;
  last_name: string;
  email: string;
  address_line1: string;
  address_line2: string;
  city: string;
  state: string;
  zip: string;
  service_type: string;
  urgency: string;
  property_type: string;
  stage: string;
  lost_reason: string;
  notes: string;
  deal_value: string;
  assigned_user_id: string;
};

/** Details and notes of the lead, saved together with one button. */
export function LeadFields({
  leadId,
  values,
  owners,
  phoneBlock,
}: {
  leadId: string;
  values: LeadValues;
  owners: { id: string; name: string }[];
  phoneBlock: ReactNode;
}) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<LeadFormState, FormData>(
    updateLead.bind(null, leadId),
    { status: "idle" },
  );
  const invalid = (name: string) =>
    state.status === "invalid" && state.fields?.includes(name) ? true : undefined;

  const input = (name: keyof LeadValues, text: string, props: Record<string, unknown> = {}) => (
    <div>
      <label htmlFor={`lf-${name}`}>{text}</label>
      <input
        id={`lf-${name}`}
        className="in"
        name={name}
        defaultValue={values[name]}
        aria-invalid={invalid(name)}
        {...props}
      />
    </div>
  );
  const select = (name: keyof LeadValues, text: string, options: [string, string][]) => (
    <div>
      <label htmlFor={`lf-${name}`}>{text}</label>
      <select id={`lf-${name}`} className="in" name={name} defaultValue={values[name]}>
        {options.map(([value, optionLabel]) => (
          <option key={value} value={value}>
            {optionLabel}
          </option>
        ))}
      </select>
    </div>
  );

  return (
    // key: re-mount with fresh defaults when the server data changes (e.g. the AI filled a field).
    <form key={JSON.stringify(values)} action={action} style={{ display: "grid", gap: 18 }}>
      <div>
        <h4>{t.pl.drawer.details}</h4>
        <div className="kv">
          {select(
            "stage",
            t.pl.drawer.stage,
            LEAD_STAGES.map((s) => [s, t.stage[s]]),
          )}
          {select("urgency", t.lead.urgency, Object.entries(t.urgency))}
          {select("assigned_user_id", t.pl.drawer.owner, [
            ["", t.pl.leads.noOwner],
            ...owners.map((o): [string, string] => [o.id, o.name]),
          ])}
          {input("deal_value", t.pl.drawer.value, { inputMode: "decimal", placeholder: "0.00" })}
          {input("first_name", t.lead.firstName, { maxLength: 80 })}
          {input("last_name", t.lead.lastName, { maxLength: 80 })}
          <div>
            <label>{t.pl.drawer.phone}</label>
            {phoneBlock}
          </div>
          {input("email", t.lead.email, { type: "email", maxLength: 320 })}
          <div style={{ gridColumn: "1/-1" }}>
            <label htmlFor="lf-address_line1">{t.lead.address}</label>
            <input
              id="lf-address_line1"
              className="in"
              name="address_line1"
              defaultValue={values.address_line1}
              maxLength={200}
            />
          </div>
          {input("address_line2", t.lead.address2, { maxLength: 200 })}
          {input("city", t.lead.city, { maxLength: 100 })}
          {input("state", t.lead.state, { maxLength: 2 })}
          {input("zip", t.lead.zip, { inputMode: "numeric", maxLength: 10 })}
          {select(
            "service_type",
            t.lead.service,
            LEAD_SERVICE_TYPES.map((s) => [s, t.service[s]]),
          )}
          {select("property_type", t.lead.property, Object.entries(t.property))}
          {values.stage === "lost" && (
            <div style={{ gridColumn: "1/-1" }}>
              {select(
                "lost_reason",
                t.lead.lostReason,
                lossOptions(t.pl3.rp.loss, values.lost_reason),
              )}
            </div>
          )}
        </div>
        {values.stage !== "lost" && <input type="hidden" name="lost_reason" value="" />}
        {invalid("deal_value") && (
          <div className="sm" style={{ color: "var(--bad)", marginTop: 6 }}>
            {t.lead.dealValueRequired}
          </div>
        )}
      </div>
      <div>
        <h4>{t.lead.notes}</h4>
        <textarea
          className="in"
          name="notes"
          rows={3}
          maxLength={10000}
          defaultValue={values.notes}
          placeholder={t.lead.notesHint}
        />
        <div className="acts" style={{ marginTop: 8, alignItems: "center" }}>
          <button type="submit" className="btn sm p" disabled={pending}>
            {t.common.save}
          </button>
          {state.status === "saved" && !pending && (
            <span className="sm" style={{ color: "var(--good)" }}>
              {t.common.saved}
            </span>
          )}
          {state.status === "invalid" && (
            <span className="sm" style={{ color: "var(--bad)" }}>
              {t.lead.invalid}
            </span>
          )}
          {state.status === "error" && (
            <span className="sm" style={{ color: "var(--bad)" }}>
              {t.common.error}
            </span>
          )}
        </div>
      </div>
    </form>
  );
}

export function NoteBox({ leadId }: { leadId: string }) {
  const { t } = useI18n();
  const [note, setNote] = useState("");
  const [pending, startTransition] = useTransition();
  const add = () =>
    note.trim() &&
    startTransition(async () => {
      const result = await addLeadNote(leadId, note).catch(() => ({ ok: false }));
      if (result.ok) setNote("");
    });
  return (
    <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
      <input
        className="in"
        value={note}
        maxLength={2000}
        placeholder={t.pl.drawer.addNote}
        onChange={(e) => setNote(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add();
          }
        }}
      />
      <button type="button" className="btn p" disabled={pending || !note.trim()} onClick={add}>
        {t.pl.drawer.add}
      </button>
    </div>
  );
}
