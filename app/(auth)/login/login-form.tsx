"use client";

import { useActionState, useTransition } from "react";
import { setLocale } from "@/app/(painel)/actions";
import { Icon } from "@/components/plenum/icon";
import type { Dictionary, Locale } from "@/lib/i18n/dictionaries";
import { signIn, type SignInState } from "./actions";

export function LoginForm({ t }: { t: Dictionary["login"] }) {
  const [state, action, pending] = useActionState<SignInState, FormData>(signIn, { error: null });
  return (
    <form action={action}>
      <label className="f">
        <span>{t.email}</span>
        <input className="in" name="email" type="email" autoComplete="email" required />
      </label>
      <label className="f">
        <span>{t.password}</span>
        <input
          className="in"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </label>
      {state.error && (
        <p role="alert" style={{ color: "var(--bad)", fontSize: 13, margin: "0 0 12px" }}>
          {t.invalid}
        </p>
      )}
      <button type="submit" className="btn p block" disabled={pending}>
        <Icon name="out" size={16} />
        {t.submit}
      </button>
    </form>
  );
}

export function LangToggle({ locale }: { locale: Locale }) {
  const [pending, startTransition] = useTransition();
  return (
    <div className="l-lang seg" role="group" aria-label="Language">
      {(["en", "pt"] as const).map((l) => (
        <button
          key={l}
          type="button"
          aria-pressed={locale === l}
          disabled={pending}
          onClick={() => startTransition(() => setLocale(l))}
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
