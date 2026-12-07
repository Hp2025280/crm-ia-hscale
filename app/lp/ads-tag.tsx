"use client";

import Script from "next/script";

/**
 * Google Ads site tag (gtag.js) and conversion events for landing pages. The tag id and the
 * conversion labels are public values from tenant_settings.google_ads.
 */

type Gtag = (...args: unknown[]) => void;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: Gtag;
  }
}

export function trackConversion(sendTo: string | null, params: Record<string, unknown> = {}) {
  if (sendTo && typeof window !== "undefined" && window.gtag) {
    window.gtag("event", "conversion", { send_to: sendTo, ...params });
  }
}

export function AdsTag({ tagId }: { tagId: string }) {
  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tagId)}`}
        strategy="afterInteractive"
      />
      <Script id="gtag-init" strategy="afterInteractive">
        {`window.dataLayer = window.dataLayer || [];
window.gtag = function(){ window.dataLayer.push(arguments); };
window.gtag('js', new Date());
window.gtag('config', ${JSON.stringify(tagId)});`}
      </Script>
    </>
  );
}

export function CallLink({
  phone,
  sendTo,
  className,
  children,
}: {
  phone: string;
  sendTo: string | null;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <a href={`tel:${phone}`} className={className} onClick={() => trackConversion(sendTo)}>
      {children}
    </a>
  );
}
