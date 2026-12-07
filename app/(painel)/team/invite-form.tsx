"use client";

import { useRef, useState, useTransition } from "react";
import { inviteMember } from "@/app/(painel)/_actions/team";
import { useI18n } from "@/components/panel/i18n-provider";
import { inputClass } from "@/components/panel/styles";
import { Button } from "@/components/ui/button";

export function InviteForm() {
  const { t } = useI18n();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const submit = (form: FormData) =>
    startTransition(async () => {
      setMessage(null);
      const result = await inviteMember({
        email: String(form.get("email") ?? ""),
        displayName: String(form.get("displayName") ?? ""),
        role: String(form.get("role") ?? "agent") as "owner" | "manager" | "agent",
      }).catch(() => ({ ok: false as const, error: "error" }));
      if (result.ok) {
        formRef.current?.reset();
        return setMessage({ ok: true, text: t.team.invited });
      }
      setMessage({ ok: false, text: t.common.error });
    });

  return (
    <form
      ref={formRef}
      action={submit}
      className="grid items-end gap-3 md:grid-cols-[1.3fr_1fr_1fr_auto]"
    >
      <label className="text-xs font-medium text-muted-foreground">
        {t.team.email}
        <input name="email" type="email" required className={inputClass} />
      </label>
      <label className="text-xs font-medium text-muted-foreground">
        {t.team.name}
        <input name="displayName" required maxLength={80} className={inputClass} />
      </label>
      <label className="text-xs font-medium text-muted-foreground">
        {t.team.role}
        <select name="role" defaultValue="agent" className={inputClass}>
          {Object.entries(t.team.roles).map(([value, roleLabel]) => (
            <option key={value} value={value}>
              {roleLabel}
            </option>
          ))}
        </select>
      </label>
      <Button type="submit" size="lg" disabled={pending}>
        {t.team.inviteSubmit}
      </Button>
      {message && (
        <p
          className={
            message.ok ? "text-sm text-good md:col-span-4" : "text-sm text-bad md:col-span-4"
          }
        >
          {message.text}
        </p>
      )}
    </form>
  );
}
