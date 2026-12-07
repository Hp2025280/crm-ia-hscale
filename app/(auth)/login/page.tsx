import { Suspense } from "react";
import { getDictionary } from "@/lib/i18n/server";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in — H SCALE" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="flex flex-1 items-center justify-center bg-gradient-to-br from-side-1 to-side-2 p-6">
      <Suspense fallback={null}>
        <LoginCard searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function LoginCard({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const { t } = await getDictionary();
  const { error } = await searchParams;
  return (
    <div className="w-full max-w-sm rounded-2xl bg-card p-8 shadow-xl">
      <p className="font-heading text-2xl font-bold tracking-tight text-brand">H SCALE</p>
      <h1 className="mt-6 font-heading text-xl font-semibold">{t.login.title}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{t.login.subtitle}</p>
      {error === "no_access" && (
        <p className="mt-4 rounded-lg bg-bad/10 px-3 py-2 text-sm text-bad">{t.login.noAccess}</p>
      )}
      <LoginForm t={t.login} />
    </div>
  );
}
