import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { createSupabaseAdminClient } from "@/lib/db/admin";
import { serverEnv } from "@/lib/env";
import { loadLandingPage } from "@/lib/landing/pages";
import { formatPhone } from "@/lib/panel/format";
import { AdsTag, CallLink } from "./ads-tag";
import { LandingForm } from "./landing-form";

async function load(slug: string | null) {
  await connection();
  const host = (await headers()).get("host");
  return loadLandingPage(createSupabaseAdminClient(), host, slug);
}

export async function landingMetadata(slug: string | null): Promise<Metadata> {
  const page = await load(slug);
  if (!page) return { title: "Not found", robots: { index: false } };
  return {
    title: `${page.content.headline} | ${page.tenantName}`,
    description: page.content.subheadline || undefined,
    // Ad landing pages are not meant for organic search.
    robots: { index: false, follow: false },
  };
}

export async function LandingView({ slug }: { slug: string | null }) {
  const page = await load(slug);
  if (!page) notFound();
  const { content, tracking } = page;

  return (
    <>
      {/* Only production loads the real tag: local tests must not reach the tenant's Ads account. */}
      {tracking.tagId && serverEnv().NODE_ENV === "production" && <AdsTag tagId={tracking.tagId} />}
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-4">
          <span className="font-heading text-xl font-bold tracking-tight">{page.tenantName}</span>
          {page.phone && (
            <CallLink
              phone={page.phone}
              sendTo={tracking.callSendTo}
              className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark"
            >
              Call {formatPhone(page.phone)}
            </CallLink>
          )}
        </div>
      </header>

      <main className="mx-auto grid max-w-5xl gap-10 px-5 py-10 md:grid-cols-[1.1fr_1fr] md:py-16">
        <section>
          <h1 className="font-heading text-4xl font-bold tracking-tight md:text-5xl">
            {content.headline}
          </h1>
          {content.subheadline && (
            <p className="mt-4 text-lg text-muted-foreground">{content.subheadline}</p>
          )}
          {content.bullets.length > 0 && (
            <ul className="mt-6 space-y-2">
              {content.bullets.map((bullet) => (
                <li key={bullet} className="flex items-center gap-2 font-medium">
                  <span aria-hidden className="text-good">
                    ✓
                  </span>
                  {bullet}
                </li>
              ))}
            </ul>
          )}
          {page.phone && (
            <p className="mt-8 text-sm text-muted-foreground">
              Prefer to talk now?{" "}
              <CallLink
                phone={page.phone}
                sendTo={tracking.callSendTo}
                className="font-semibold text-brand underline"
              >
                Call {formatPhone(page.phone)}
              </CallLink>
            </p>
          )}
        </section>

        <section className="rounded-[var(--radius)] border border-border bg-card p-6 shadow-sm">
          <LandingForm
            slug={page.slug}
            cta={content.cta}
            consentVersion={page.consentVersion}
            consentText={page.consentText}
            leadSendTo={tracking.leadSendTo}
            defaultService={page.serviceType}
          />
        </section>
      </main>

      <footer className="border-t border-border py-6 text-center text-xs text-muted-foreground">
        © {new Date().getFullYear()} {page.tenantName}
      </footer>
    </>
  );
}
