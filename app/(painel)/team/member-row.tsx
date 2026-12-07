"use client";

import { useState, useTransition } from "react";
import { updateMember } from "@/app/(painel)/_actions/team";
import { useI18n } from "@/components/panel/i18n-provider";
import { inputClass } from "@/components/panel/styles";
import { Button } from "@/components/ui/button";

type Values = { displayName: string; role: string; alertPhone: string; receivesAlerts: boolean };

type Props = {
  membershipId: string;
  email: string;
  isSelf: boolean;
  canEdit: boolean;
  canChangeRole: boolean;
  values: Values;
};

export function MemberRow({ membershipId, email, isSelf, canEdit, canChangeRole, values }: Props) {
  const { t } = useI18n();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const submit = (form: FormData) =>
    startTransition(async () => {
      setMessage(null);
      const result = await updateMember(membershipId, {
        displayName: String(form.get("displayName") ?? ""),
        role: String(form.get("role") ?? values.role) as "owner" | "manager" | "agent",
        alertPhone: String(form.get("alertPhone") ?? ""),
        receivesAlerts: form.get("receivesAlerts") === "on",
      }).catch(() => ({ ok: false as const, error: "error" }));
      if (result.ok) return setMessage({ ok: true, text: t.common.saved });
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
    <form
      action={submit}
      className="grid items-end gap-3 py-4 md:grid-cols-[1.3fr_1fr_1fr_auto_auto]"
    >
      <label className="text-xs font-medium text-muted-foreground">
        {t.team.name}
        {isSelf && <span className="ml-1 text-brand">({t.team.you})</span>}
        <input
          name="displayName"
          defaultValue={values.displayName}
          required
          maxLength={80}
          disabled={!canEdit}
          className={inputClass}
        />
        <span className="mt-1 block truncate font-normal">{email}</span>
      </label>
      <label className="text-xs font-medium text-muted-foreground">
        {t.team.role}
        <select
          name="role"
          defaultValue={values.role}
          disabled={!canChangeRole}
          className={inputClass}
        >
          {Object.entries(t.team.roles).map(([value, roleLabel]) => (
            <option key={value} value={value}>
              {roleLabel}
            </option>
          ))}
        </select>
        <span className="mt-1 block">&nbsp;</span>
      </label>
      <label className="text-xs font-medium text-muted-foreground">
        {t.team.alertPhone}
        <input
          name="alertPhone"
          type="tel"
          defaultValue={values.alertPhone}
          disabled={!canEdit}
          className={inputClass}
        />
        <span className="mt-1 block">&nbsp;</span>
      </label>
      <label className="flex items-center gap-2 pb-7 text-sm">
        <input
          name="receivesAlerts"
          type="checkbox"
          defaultChecked={values.receivesAlerts}
          disabled={!canEdit}
          className="size-4 accent-[var(--brand)]"
        />
        {t.team.receivesAlerts}
      </label>
      <div className="pb-6">
        {canEdit && (
          <Button type="submit" variant="outline" disabled={pending}>
            {t.common.save}
          </Button>
        )}
        {message && (
          <p className={message.ok ? "mt-1 text-xs text-good" : "mt-1 text-xs text-bad"}>
            {message.text}
          </p>
        )}
      </div>
    </form>
  );
}
