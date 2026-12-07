"use client";

import { useActionState, useEffect } from "react";
import { DICTIONARIES } from "@/lib/i18n/dictionaries";
import { SERVICE_TYPES, type ServiceType } from "@/lib/leads/services";
import { trackConversion } from "./ads-tag";
import { type LandingFormState, submitLanding } from "./actions";
import { captureAttribution } from "./attribution";

const inputClass =
  "mt-1 block w-full rounded-lg border border-input bg-background px-3 py-2.5 text-base outline-none transition focus:border-ring focus:ring-3 focus:ring-ring/20 aria-invalid:border-bad";

const SERVICE_LABELS = DICTIONARIES.en.service;

export function LandingForm({
  slug,
  cta,
  consentVersion,
  consentText,
  leadSendTo,
  defaultService,
}: {
  slug: string;
  cta: string;
  consentVersion: string;
  consentText: string;
  leadSendTo: string | null;
  defaultService: ServiceType | null;
}) {
  const [state, action, pending] = useActionState<LandingFormState, FormData>(
    (prev, formData) => {
      // Ad click data comes from the URL or the 90-day cookie, read at submit time.
      for (const [key, value] of Object.entries(captureAttribution())) formData.set(key, value);
      return submitLanding(prev, formData);
    },
    { status: "idle" },
  );

  useEffect(() => {
    // Store the click on the first visit, so a lead who comes back later is still attributed.
    captureAttribution();
  }, []);

  useEffect(() => {
    // Only a newly created lead counts as a conversion (transaction_id dedups reloads).
    if (state.status === "ok" && state.conversionId) {
      trackConversion(leadSendTo, { transaction_id: state.conversionId });
    }
  }, [state, leadSendTo]);

  if (state.status === "ok") {
    return (
      <div role="status" className="py-8 text-center">
        <p className="font-heading text-2xl font-bold">Thank you!</p>
        <p className="mt-2 text-muted-foreground">
          We received your request. Our team will text you shortly and reach out during business
          hours.
        </p>
      </div>
    );
  }

  const invalid = (field: string) => state.status === "error" && state.fields.includes(field);

  return (
    <form action={action} className="space-y-4">
      <h2 className="font-heading text-xl font-semibold">{cta}</h2>
      <input type="hidden" name="page" value={slug} />
      <input type="hidden" name="consent_version" value={consentVersion} />
      <div aria-hidden className="absolute -left-[9999px]">
        <label>
          Website
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-medium">
          First name
          <input
            name="first_name"
            required
            maxLength={80}
            autoComplete="given-name"
            aria-invalid={invalid("first_name")}
            className={inputClass}
          />
        </label>
        <label className="block text-sm font-medium">
          Last name
          <input
            name="last_name"
            maxLength={80}
            autoComplete="family-name"
            className={inputClass}
          />
        </label>
      </div>
      <label className="block text-sm font-medium">
        Mobile phone
        <input
          name="phone"
          type="tel"
          required
          autoComplete="tel"
          aria-invalid={invalid("phone")}
          className={inputClass}
        />
      </label>
      <div className="grid grid-cols-[1fr_8rem] gap-3">
        <label className="block text-sm font-medium">
          Email <span className="font-normal text-muted-foreground">(optional)</span>
          <input
            name="email"
            type="email"
            autoComplete="email"
            aria-invalid={invalid("email")}
            className={inputClass}
          />
        </label>
        <label className="block text-sm font-medium">
          ZIP code
          <input
            name="zip"
            inputMode="numeric"
            pattern="\d{5}"
            maxLength={5}
            autoComplete="postal-code"
            aria-invalid={invalid("zip")}
            className={inputClass}
          />
        </label>
      </div>
      <label className="block text-sm font-medium">
        What do you need?
        <select name="service_type" defaultValue={defaultService ?? ""} className={inputClass}>
          <option value="">Not sure yet</option>
          {SERVICE_TYPES.map((key) => (
            <option key={key} value={key}>
              {SERVICE_LABELS[key]}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-medium">
        Tell us a bit more <span className="font-normal text-muted-foreground">(optional)</span>
        <textarea name="message" rows={3} maxLength={1000} className={inputClass} />
      </label>

      <label className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
        <input
          name="consent"
          type="checkbox"
          value="yes"
          required
          aria-invalid={invalid("consent")}
          className="mt-0.5 size-4 shrink-0"
        />
        <span>{consentText}</span>
      </label>

      {state.status === "error" && (
        <p role="alert" className="text-sm text-bad">
          Please check the highlighted fields and try again.
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-brand px-4 py-3 text-base font-semibold text-white transition hover:bg-brand-dark disabled:opacity-60"
      >
        {pending ? "Sending…" : cta}
      </button>
    </form>
  );
}
