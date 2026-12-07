import { Suspense } from "react";
import { PageHeader, Section } from "@/components/panel/ui";
import { getDictionary } from "@/lib/i18n/server";
import { PasswordForm } from "./password-form";

export const metadata = { title: "Password — H SCALE" };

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
    <div className="max-w-md">
      <PageHeader title={t.account.title} />
      <Section title={t.account.subtitle}>
        <PasswordForm />
      </Section>
    </div>
  );
}
