import "../plenum.css";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { connection } from "next/server";
import { BrandMark } from "@/components/plenum/icon";
import { LinkSeg } from "@/components/plenum/link-seg";
import { createSupabaseAdminClient } from "@/lib/db/admin";
import { PUBLIC_TEXT } from "@/lib/i18n/public";
import { bookingDays, periodsFor } from "@/lib/landing/booking";
import { loadPublicPage, type PublicPageKind } from "@/lib/landing/public-pages";
import { formatPhone } from "@/lib/panel/format";
import { PublicForm } from "./public-form";

type Lang = "en" | "pt";

export const publicMetadata: Metadata = { robots: { index: false, follow: false } };

async function pickLang(param: string | string[] | undefined): Promise<Lang> {
  if (param === "pt" || param === "en") return param;
  const accept = (await headers()).get("accept-language") ?? "";
  return accept.toLowerCase().startsWith("pt") ? "pt" : "en";
}

/** Plenum's public page shell: company, language switch, then the form or "not available". */
export async function PublicView({
  kind,
  searchParams,
}: {
  kind: PublicPageKind;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const lang = await pickLang((await searchParams).lang);
  const tx = PUBLIC_TEXT[lang];
  const page = await loadPublicPage(
    createSupabaseAdminClient(),
    (await headers()).get("host"),
    kind,
  );

  const now = new Date();
  const hours = page?.tenant.settings.business_hours;
  const days = hours
    ? bookingDays(now, hours).map((date) => ({ date, periods: periodsFor(hours, date) }))
    : [];

  return (
    <div className="pl">
      <div className="pubp">
        <div className="pubc">
          <div className="pubtop">
            <div className="logo">
              <BrandMark />
            </div>
            <div className="grow">
              <b>{page?.tenant.name ?? "Plenum"}</b>
              <div className="sm">{kind === "book" ? tx.bookSub : tx.callbackSub}</div>
            </div>
            <LinkSeg
              value={lang}
              options={[
                { value: "en", label: "EN" },
                { value: "pt", label: "PT" },
              ]}
              hrefs={{ en: "?lang=en", pt: "?lang=pt" }}
            />
          </div>

          {page ? (
            <PublicForm
              kind={kind}
              lang={lang}
              days={days}
              services={page.services}
              consentText={page.consentText}
              phone={page.phone ? { e164: page.phone, label: formatPhone(page.phone) } : null}
            />
          ) : (
            <div className="pubok">
              <h2>{tx.unavailable}</h2>
              <p className="sm">{tx.unavailableText}</p>
            </div>
          )}

          <div className="pubft">{tx.powered}</div>
        </div>
      </div>
    </div>
  );
}
