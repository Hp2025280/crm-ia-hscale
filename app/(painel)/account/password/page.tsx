import { Suspense } from "react";
import { PageHead } from "@/components/plenum/ui";
import { getDictionary } from "@/lib/i18n/server";
import { PasswordForm } from "./password-form";

export const metadata = { title: "Password — Plenum" };

export default function PasswordPage() {
  return (
    <Suspense fallback={null}>
      <Password />
    </Suspense>
  );
}

async function Password() {
  const { t } = await getDictionary();
  return (
    <div style={{ maxWidth: 440 }}>
      <PageHead eyebrow="Plenum" title={t.account.title} sub={t.account.subtitle} />
      <section className="card">
        <PasswordForm />
      </section>
    </div>
  );
}
