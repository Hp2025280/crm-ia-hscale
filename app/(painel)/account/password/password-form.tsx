"use client";

import { useActionState } from "react";
import { useI18n } from "@/components/panel/i18n-provider";
import { inputClass } from "@/components/panel/styles";
import { Button } from "@/components/ui/button";
import { type PasswordState, setPassword } from "./actions";

export function PasswordForm() {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<PasswordState, FormData>(setPassword, {
    error: null,
  });
  return (
    <form action={action} className="space-y-3">
      <label className="block text-sm font-medium">
        {t.account.password}
        <input
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
          className={inputClass}
        />
      </label>
      <label className="block text-sm font-medium">
        {t.account.confirm}
        <input
          name="confirm"
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
          className={inputClass}
        />
      </label>
      {state.error && <p className="text-sm text-bad">{t.account.errors[state.error]}</p>}
      <Button type="submit" disabled={pending}>
        {t.common.save}
      </Button>
    </form>
  );
}
