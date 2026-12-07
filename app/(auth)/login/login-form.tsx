"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/panel/styles";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { signIn, type SignInState } from "./actions";

export function LoginForm({ t }: { t: Dictionary["login"] }) {
  const [state, action, pending] = useActionState<SignInState, FormData>(signIn, { error: null });
  return (
    <form action={action} className="mt-6 space-y-4">
      <label className="block text-sm font-medium">
        {t.email}
        <input name="email" type="email" autoComplete="email" required className={inputClass} />
      </label>
      <label className="block text-sm font-medium">
        {t.password}
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className={inputClass}
        />
      </label>
      {state.error && <p className="text-sm text-bad">{t.invalid}</p>}
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {t.submit}
      </Button>
    </form>
  );
}
