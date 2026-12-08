import "../../plenum.css";
import { Suspense } from "react";
import { BrandMark } from "@/components/plenum/icon";
import { getDictionary } from "@/lib/i18n/server";
import { LangToggle, LoginForm } from "./login-form";

export const metadata = { title: "Sign in — Plenum" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <div className="pl">
      <Suspense fallback={<div className="login" />}>
        <Login searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Login({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const { locale, t } = await getDictionary();
  const { error } = await searchParams;
  return (
    <div className="login">
      <div className="l-art">
        <i />
        <div className="brand">
          <div className="logo">
            <BrandMark />
          </div>
          <div>
            <b>Plenum</b>
            <small>{t.pl.tagline}</small>
          </div>
        </div>
        <div>
          <h1>{t.pl.login.headline}</h1>
          <p>{t.pl.login.pitch}</p>
        </div>
        <div className="by">{t.pl.login.by}</div>
      </div>
      <div className="l-form">
        <LangToggle locale={locale} />
        <div className="l-box">
          <h2>{t.pl.login.title}</h2>
          <div className="sub">{t.pl.login.sub}</div>
          {error === "no_access" && <div className="callout bad">{t.login.noAccess}</div>}
          <LoginForm t={t.login} />
          <div className="l-note">{t.pl.login.note}</div>
        </div>
      </div>
    </div>
  );
}
