"use client";

import { useActionState } from "react";
import { useI18n } from "@/components/panel/i18n-provider";
import { type PasswordState, setPassword } from "./actions";

export function PasswordForm() {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<PasswordState, FormData>(setPassword, {
    error: null,
  });
  return (
    <form action={action}>
      <label className="f">
        <span>{t.account.password}</span>
        <input
          className="in"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
        />
      </label>
      <label className="f">
        <span>{t.account.confirm}</span>
        <input
          className="in"
          name="confirm"
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
        />
      </label>
      {state.error && (
        <p style={{ color: "var(--bad)", fontSize: 13, margin: "0 0 12px" }}>
          {t.account.errors[state.error]}
        </p>
      )}
      <button type="submit" className="btn p" disabled={pending}>
        {t.common.save}
      </button>
    </form>
  );
}
