"use client";

import { useState, useTransition } from "react";
import { inviteMember, updateMember } from "@/app/(painel)/_actions/team";
import { useI18n } from "@/components/panel/i18n-provider";
import { Icon } from "@/components/plenum/icon";
import { Modal } from "@/components/plenum/modal";
import { ROLES, type Role } from "@/lib/leads/stages";

type Msg = { ok: boolean; text: string } | null;

function MessageLine({ message }: { message: Msg }) {
  if (!message) return null;
  return (
    <div className="sm" style={{ color: message.ok ? "var(--good)" : "var(--bad)", marginTop: 6 }}>
      {message.text}
    </div>
  );
}

function RoleSelect({ defaultValue, disabled }: { defaultValue: string; disabled?: boolean }) {
  const { t } = useI18n();
  return (
    <select className="in" name="role" defaultValue={defaultValue} disabled={disabled}>
      {ROLES.map((r) => (
        <option key={r} value={r}>
          {t.team.roles[r]}
        </option>
      ))}
    </select>
  );
}

export function EditMemberButton({
  membershipId,
  canChangeRole,
  values,
}: {
  membershipId: string;
  canChangeRole: boolean;
  values: { displayName: string; role: string; alertPhone: string; receivesAlerts: boolean };
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<Msg>(null);

  const submit = (form: FormData) =>
    startTransition(async () => {
      setMessage(null);
      const result = await updateMember(membershipId, {
        displayName: String(form.get("displayName") ?? ""),
        role: String(form.get("role") ?? values.role) as Role,
        alertPhone: String(form.get("alertPhone") ?? ""),
        receivesAlerts: form.get("receivesAlerts") === "on",
      }).catch(() => ({ ok: false as const, error: "error" }));
      if (result.ok) {
        setOpen(false);
        return;
      }
      const text =
        result.error === "invalid_phone"
          ? t.team.invalidPhone
          : result.error === "last_owner"
            ? t.team.lastOwner
            : result.error === "owner_only"
              ? t.team.ownerOnly
              : t.common.error;
      setMessage({ ok: false, text });
    });

  return (
    <>
      <button type="button" className="btn sm" onClick={() => setOpen(true)}>
        <Icon name="edit" size={14} />
        {t.pl.team.edit}
      </button>
      {open && (
        <Modal
          title={values.displayName}
          onClose={() => setOpen(false)}
          footer={
            <>
              <button type="button" className="btn" onClick={() => setOpen(false)}>
                {t.common.cancel}
              </button>
              <button type="submit" form="member-form" className="btn p" disabled={pending}>
                {t.common.save}
              </button>
            </>
          }
        >
          <form id="member-form" action={submit}>
            <label className="f">
              <span>{t.team.name}</span>
              <input
                className="in"
                name="displayName"
                defaultValue={values.displayName}
                required
                maxLength={80}
              />
            </label>
            <label className="f">
              <span>{t.team.role}</span>
              <RoleSelect defaultValue={values.role} disabled={!canChangeRole} />
            </label>
            <label className="f">
              <span>{t.team.alertPhone}</span>
              <input className="in" name="alertPhone" type="tel" defaultValue={values.alertPhone} />
            </label>
            <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
              <input name="receivesAlerts" type="checkbox" defaultChecked={values.receivesAlerts} />
              {t.team.receivesAlerts}
            </label>
            <MessageLine message={message} />
          </form>
        </Modal>
      )}
    </>
  );
}

export function InviteButton() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<Msg>(null);

  const submit = (form: FormData) =>
    startTransition(async () => {
      setMessage(null);
      const result = await inviteMember({
        email: String(form.get("email") ?? ""),
        displayName: String(form.get("displayName") ?? ""),
        role: String(form.get("role") ?? "office") as Role,
      }).catch(() => ({ ok: false as const, error: "error" }));
      setMessage(
        result.ok ? { ok: true, text: t.team.invited } : { ok: false, text: t.common.error },
      );
    });

  return (
    <>
      <button
        type="button"
        className="btn p"
        onClick={() => {
          setMessage(null);
          setOpen(true);
        }}
      >
        <Icon name="plus" size={16} />
        {t.pl.team.add}
      </button>
      {open && (
        <Modal
          title={t.team.invite}
          onClose={() => setOpen(false)}
          footer={
            <>
              <button type="button" className="btn" onClick={() => setOpen(false)}>
                {t.common.cancel}
              </button>
              <button type="submit" form="invite-form" className="btn p" disabled={pending}>
                {t.team.inviteSubmit}
              </button>
            </>
          }
        >
          <form id="invite-form" action={submit}>
            <label className="f">
              <span>{t.team.name}</span>
              <input className="in" name="displayName" required maxLength={80} autoFocus />
            </label>
            <label className="f">
              <span>{t.team.email}</span>
              <input className="in" name="email" type="email" required />
            </label>
            <label className="f">
              <span>{t.team.role}</span>
              <RoleSelect defaultValue="office" />
            </label>
            <MessageLine message={message} />
          </form>
        </Modal>
      )}
    </>
  );
}
